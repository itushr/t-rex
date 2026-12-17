use axum::{http::StatusCode, routing::get, Json, Router};
use serde_json::{json, Value};

use crate::app::AppState;
use crate::modules;

async fn health() -> (StatusCode, Json<Value>) {
    (
        StatusCode::OK,
        Json(json!({
            "message": "engine is fuckin' fine",
            "timestamp": chrono::Utc::now().to_rfc3339(),
        })),
    )
}

pub fn create_routes() -> Router<AppState> {
    Router::new()
        .route("/health", get(health))
        .merge(modules::train::routes())
}
