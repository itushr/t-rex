use std::time::Duration;

use axum::{extract::State, http::StatusCode, Json};
use serde::Deserialize;
use serde_json::{json, Value};
use tracing::error;

use crate::app::AppState;
use crate::db::dashboard::DashboardItem;
use crate::middleware::auth::AuthUser;
use crate::modules::simulation::autoplay::{
    game_registry::normalize_game_id, simulate_artifact, SimulationError, SimulationLimits,
};

const TEST_TIME_LIMIT: Duration = Duration::from_secs(60);
const TEST_EPISODES_LIMIT: usize = 1;
const R2_FETCH_TIMEOUT: Duration = Duration::from_secs(20);

#[derive(Debug, Deserialize)]
pub struct TestModelBody {
    pub id: Option<String>,
    pub model_id: Option<String>,
    pub game: Option<String>,
    pub game_id: Option<String>,
}

fn sim_error_to_http(err: SimulationError) -> (StatusCode, Json<Value>) {
    let (status, detail) = match err {
        SimulationError::BadRequest(msg) | SimulationError::Unsupported(msg) => {
            (StatusCode::BAD_REQUEST, msg)
        }
        SimulationError::Internal(msg) => (StatusCode::INTERNAL_SERVER_ERROR, msg),
    };
    (status, Json(json!({ "detail": detail })))
}

/// Runs an isolated single-episode (1 min wall-clock max) headless test simulation for a saved model.
pub async fn test_model(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<TestModelBody>,
) -> (StatusCode, Json<Value>) {
    let model_id = body
        .model_id
        .as_deref()
        .or(body.id.as_deref())
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 64);

    let Some(model_id) = model_id else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "Valid model id is required" })),
        );
    };

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @apis/models/test_model config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let row = match sqlx::query_as::<_, DashboardItem>(
        "SELECT id, user_id, display_name, list, game, type, config, key, timestamp \
         FROM dashboard \
         WHERE id = $1 AND user_id = $2 AND type = 'model' \
         LIMIT 1",
    )
    .bind(model_id)
    .bind(&auth.user_id)
    .fetch_optional(db)
    .await
    {
        Ok(Some(item)) => item,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(json!({ "detail": "Model not found" })),
            );
        }
        Err(err) => {
            error!("error @apis/models/test_model db query: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let Some(resolved_game) = normalize_game_id(&row.game) else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": format!("Unsupported game '{}'", row.game) })),
        );
    };

    if let Some(requested_game) = body
        .game_id
        .as_deref()
        .or(body.game.as_deref())
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let Some(norm_req) = normalize_game_id(requested_game) else {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "detail": format!("Unsupported game '{requested_game}'") })),
            );
        };
        if norm_req != resolved_game {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "detail": "Model does not belong to the requested game" })),
            );
        }
    }

    let policy_bytes = match tokio::time::timeout(R2_FETCH_TIMEOUT, r2.get_bytes(&row.key)).await {
        Ok(Ok(bytes)) => bytes,
        Ok(Err(err)) => {
            error!("error @apis/models/test_model r2 fetch: {}", err);
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({ "detail": "Failed to fetch model artifact from storage" })),
            );
        }
        Err(_) => {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({ "detail": "Timed out fetching model artifact" })),
            );
        }
    };

    match simulate_artifact(
        resolved_game,
        row.config,
        policy_bytes,
        SimulationLimits {
            time_limit: TEST_TIME_LIMIT,
            episodes_limit: TEST_EPISODES_LIMIT,
            per_episode_time_limit: false,
        },
        None,
    )
    .await
    {
        Ok(res) => (
            StatusCode::OK,
            Json(json!({
                "limiting": res.limiting,
                "scores": res.scores,
            })),
        ),
        Err(err) => sim_error_to_http(err),
    }
}
