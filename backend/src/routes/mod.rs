use axum::{http::StatusCode, routing::get, Json, Router};
use serde_json::{json, Value};

use crate::app::AppState;
use crate::modules;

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
        .nest("/auth", modules::auth::routes())
        .nest("/dashboard", modules::dashboard::routes())
        .nest("/datasets", modules::datasets::routes())
        .nest("/gameplay", modules::gameplay::routes())
        .nest("/models", modules::models::routes());

    Router::new()
        .route("/health", get(health))
        .merge(modules::train::routes())
        .nest("/api", api_router)
}
