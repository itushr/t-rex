pub mod handler;

use axum::{routing::post, Router};

use crate::app::AppState;

pub fn routes() -> Router<AppState> {
    Router::new().route("/save", post(handler::save_gameplay))
}
