pub mod handler;

use axum::{
    routing::{get, post},
    Router,
};

use crate::app::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/fetch", post(handler::fetch_file))
        .route("/list", get(handler::list_files))
}
