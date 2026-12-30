pub mod dto;
pub mod evaluate;
pub mod files;
pub mod handler;
pub mod train;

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
        .route("/{id}/files", get(files::list_files))
        .route("/{id}/datasets", post(files::save_dataset))
        .route(
            "/{id}/files/{file_id}",
            get(files::get_file).delete(files::remove_file),
        )
        .route("/{id}/train", post(train::train_challenge_model))
        .route("/{id}/test", post(evaluate::run_test_challenge))
        .route("/{id}/submit", post(evaluate::submit_challenge))
}
