pub mod handler;

use axum::{
    routing::{get, post},
    Router,
};

use crate::app::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/guest", post(handler::create_guest))
        .route("/me", get(handler::get_me))
        .route("/logout", post(handler::logout))
}
