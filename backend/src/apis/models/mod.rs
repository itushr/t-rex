pub mod handler;
pub mod save_rl;
pub mod save_rl_dto;
pub mod test_model;

use axum::{
    routing::{get, post},
    Router,
};

use crate::app::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/fetchurl", get(handler::fetch_model_url))
        .route("/save-rl", post(save_rl::save_rl_model))
        .route("/test", post(test_model::test_model))
}
