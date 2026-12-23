use axum::{extract::State, http::StatusCode, Json};
use serde::Deserialize;
use serde_json::{json, Value};
use tracing::error;

use crate::app::AppState;
use crate::db::dashboard::DashboardItem;
use crate::middleware::auth::AuthUser;

const SIGNED_URL_TTL_SECONDS: u64 = 300;

#[derive(Debug, Deserialize)]
pub struct FetchFileBody {
    pub id: String,
}

/// Fetches a user's file metadata/config from `dashboard` and returns a presigned R2 GET URL.
pub async fn fetch_file(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<FetchFileBody>,
) -> (StatusCode, Json<Value>) {
    let file_id = body.id.trim();
    if file_id.is_empty() || file_id.len() > 64 {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "Valid file id is required" })),
        );
    }

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @apis/file/fetch_file config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let row = match sqlx::query_as::<_, DashboardItem>(
        "SELECT id, user_id, display_name, list, game, type, config, key, timestamp \
         FROM dashboard WHERE id = $1 AND user_id = $2 LIMIT 1",
    )
    .bind(file_id)
    .bind(&auth.user_id)
    .fetch_optional(db)
    .await
    {
        Ok(r) => r,
        Err(err) => {
            error!("error @apis/file/fetch_file query: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let Some(item) = row else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "detail": "File not found" })),
        );
    };

    let signed_url = r2.create_presigned_get_url(&item.key, SIGNED_URL_TTL_SECONDS);

    (
        StatusCode::OK,
        Json(json!({
            "id": item.id,
            "user_id": item.user_id,
            "display_name": item.display_name,
            "list": item.list,
            "game": item.game,
            "type": item.item_type,
            "config": item.config,
            "key": item.key,
            "timestamp": item.timestamp,
            "url": signed_url,
            "expires_in": SIGNED_URL_TTL_SECONDS,
        })),
    )
}
