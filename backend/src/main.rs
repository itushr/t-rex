mod apis;
mod app;
mod brand;
mod config;
mod db;
mod middleware;
mod modules;
mod routes;
mod storage;
mod utils;
mod ws;

use tokio::net::TcpListener;
use tracing::info;

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt::init();

    let (app, port) = app::create_app();
    let address = format!("0.0.0.0:{port}");

    let listener = TcpListener::bind(&address)
        .await
        .expect("error @main.rs: failed to bind address");

    println!("{}", brand::BANNER);
    info!("> backend running at http://localhost:{}", port);

    axum::serve(listener, app)
        .await
        .expect("error @main.rs: failed to start server");
}
