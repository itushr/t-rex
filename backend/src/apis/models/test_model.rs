use std::time::Duration;

use axum::{extract::State, http::StatusCode, Json};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::app::AppState;
use crate::middleware::auth::AuthUser;
use crate::modules::simulation::reinforcement::{
    simulate, SimulationLimits, SimulationRequest,
};

const TEST_TIME_LIMIT: Duration = Duration::from_secs(60);
const TEST_EPISODES_LIMIT: usize = 1;

#[derive(Debug, Deserialize)]
pub struct TestModelBody {
    pub id: Option<String>,
    pub model_id: Option<String>,
    pub game: Option<String>,
    pub game_id: Option<String>,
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

    let game_id = body
        .game_id
        .as_deref()
        .or(body.game.as_deref())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);

    let req = SimulationRequest {
        user_id: auth.user_id,
        model_id: model_id.to_string(),
        game_id,
        limits: SimulationLimits {
            time_limit: TEST_TIME_LIMIT,
            episodes_limit: TEST_EPISODES_LIMIT,
        },
    };

    match simulate(&state, req).await {
        Ok(res) => (
            StatusCode::OK,
            Json(json!({
                "limiting": res.limiting,
                "scores": res.scores,
            })),
        ),
        Err(err) => {
            let (status, detail) = err.into_http();
            (status, Json(json!({ "detail": detail })))
        }
    }
}
