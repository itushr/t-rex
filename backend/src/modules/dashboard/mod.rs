pub mod handler;

use axum::{routing::get, Router};

use crate::app::AppState;

pub fn routes() -> Router<AppState> {
    Router::new().route("/", get(handler::list_files))
}
