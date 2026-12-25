pub mod handler;
pub mod hub;
pub mod protocol;

use axum::{Router, routing::get};

use crate::app::AppState;

pub fn routes() -> Router<AppState> {
    Router::new().route("/ws", get(handler::ws_upgrade))
}
