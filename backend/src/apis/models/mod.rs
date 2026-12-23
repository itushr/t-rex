pub mod handler;
pub mod save_rl;
pub mod save_rl_dto;

use axum::{
    routing::{get, post},
    Router,
};

use crate::app::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/fetchurl", get(handler::fetch_model_url))
        .route("/train", post(handler::train_model))
        .route("/save-rl", post(save_rl::save_rl_model))
}
