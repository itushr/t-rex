use axum::{
    extract::DefaultBodyLimit,
    http::{HeaderValue, Method},
    Router,
};
use sqlx::PgPool;
use tower_http::cors::{AllowHeaders, AllowOrigin, CorsLayer};
use tower_http::trace::TraceLayer;

use crate::apis::models::train_jobs::TrainJobRegistry;
use crate::config::database::{create_pool, spawn_warmup};
use crate::config::env::AppConfig;
use crate::storage::r2::R2Client;
use crate::ws::hub::WsHub;

const MAX_BODY_BYTES: usize = 25 * 1024 * 1024;

#[derive(Clone)]
pub struct AppState {
    pub config: AppConfig,
    pub db: Result<PgPool, String>,
    pub r2: Result<R2Client, String>,
    pub ws_hub: WsHub,
    pub train_jobs: TrainJobRegistry,
}

impl AppState {
    pub fn from_env() -> Self {
        let config = AppConfig::from_env();
        let db = if config.database_url.is_empty() {
            Err("missing required env var DATABASE_URL".to_string())
        } else {
            create_pool(&config.database_url)
                .map(|pool| {
                    spawn_warmup(pool.clone());
                    pool
                })
                .map_err(|e| format!("database pool init failed: {e}"))
        };
        let r2 = R2Client::from_env().map_err(|e| e.to_string());
        let ws_hub = WsHub::new();
        let train_jobs = TrainJobRegistry::new();

        Self { config, db, r2, ws_hub, train_jobs }
    }

    pub fn db(&self) -> Result<&PgPool, &str> {
        self.db.as_ref().map_err(|s| s.as_str())
    }

    pub fn r2(&self) -> Result<&R2Client, &str> {
        self.r2.as_ref().map_err(|s| s.as_str())
    }
}

fn build_cors_layer(origins: &[String]) -> CorsLayer {
    let allow_origin = if !origins.is_empty() {
        let parsed: Vec<HeaderValue> = origins
            .iter()
            .filter_map(|o| HeaderValue::from_str(o).ok())
            .collect();
        AllowOrigin::list(parsed)
    } else {
        AllowOrigin::predicate(|origin, _| {
            origin
                .to_str()
                .map(|s| s.starts_with("http://") || s.starts_with("https://"))
                .unwrap_or(false)
        })
    };

    CorsLayer::new()
        .allow_origin(allow_origin)
        .allow_credentials(true)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers(AllowHeaders::mirror_request())
}

pub fn create_app() -> (Router, u16) {
    let state = AppState::from_env();
    let port = state.config.port;
    let cors = build_cors_layer(&state.config.cors_origins);

    let router = crate::routes::create_routes()
        .layer(DefaultBodyLimit::max(MAX_BODY_BYTES))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state);

    (router, port)
}
