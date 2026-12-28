use axum::{http::StatusCode, routing::get, Json, Router};
use serde_json::{json, Value};

use crate::apis;
use crate::app::AppState;
use crate::ws;

async fn health() -> (StatusCode, Json<Value>) {
    (
        StatusCode::OK,
        Json(json!({
            "message": "server is fuckin' live",
            "timestamp": chrono::Utc::now().to_rfc3339(),
        })),
    )
}

pub fn create_routes() -> Router<AppState> {
    let api_router = Router::new()
        .route("/health", get(health))
        .nest("/auth", apis::auth::routes())
        .nest("/challenges", apis::challenges::routes())
        .nest("/files", apis::files::routes())
        .nest("/models", apis::models::routes())
        .merge(ws::routes());

    Router::new()
        .route("/health", get(health))
        .nest("/api", api_router)
}
