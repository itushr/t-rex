use axum::Router;

pub fn create_app() -> Router {
    crate::routes::create_routes()
}