use axum::{http::StatusCode, routing::get, Json, Router};
use serde_json::{json, Value};

use crate::apis;
use crate::app::AppState;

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
        .nest("/dashboard", apis::dashboard::routes())
        .nest("/datasets", apis::datasets::routes())
        .nest("/file", apis::file::routes())
        .nest("/gameplay", apis::gameplay::routes())
        .nest("/models", apis::models::routes());

    Router::new()
        .route("/health", get(health))
        .merge(apis::train::routes())
        .nest("/api", api_router)
}
