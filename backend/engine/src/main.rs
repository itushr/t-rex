mod app;
mod config;
mod ml;
mod modules;
mod routes;
mod storage;
mod utils;

use tokio::net::TcpListener;
use tracing::info;

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt::init();

    let port = config::env::port();

    let app = app::create_app();

    let address = format!("0.0.0.0:{}", port);

    let listener = TcpListener::bind(&address)
        .await
        .expect("error @main.rs: failed to bind address");

    info!("> engine running at http://localhost:{}", port);

    axum::serve(listener, app)
        .await
        .expect("error @main.rs: failed to start server");
}