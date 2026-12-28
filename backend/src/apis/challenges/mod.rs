pub mod dto;
pub mod handler;

use axum::{
    routing::{get, post},
    Router,
};

use crate::app::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", get(handler::list_challenges).post(handler::create_challenge))
        .route("/create", post(handler::create_challenge))
        .route("/{id}", get(handler::get_challenge))
}
