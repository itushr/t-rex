use axum::Router;

use crate::storage::r2::R2Client;

#[derive(Clone)]
pub struct AppState {
    pub r2: Result<R2Client, String>,
}

impl AppState {
    pub fn from_env() -> Self {
        Self {
            r2: R2Client::from_env().map_err(|e| e.to_string()),
        }
    }
}

pub fn create_app() -> Router {
    let state = AppState::from_env();
    crate::routes::create_routes().with_state(state)
}
