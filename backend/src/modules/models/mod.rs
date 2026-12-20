pub mod handler;

use axum::{
    routing::{get, post},
    Router,
};

use crate::app::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/fetchurl", get(handler::fetch_model_url))
        .route("/train", post(handler::train_model))
}
