use std::time::Duration;

use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;
use tracing::{info, warn};

/// Creates a lazy Postgres connection pool configured for serverless/remote Postgres.
pub fn create_pool(database_url: &str) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new()
        .max_connections(10)
        .acquire_timeout(Duration::from_secs(10))
        .connect_lazy(database_url)
}

/// Warms the pool in the background without blocking startup.
pub fn spawn_warmup(pool: PgPool) {
    tokio::spawn(async move {
        match sqlx::query_scalar::<_, i32>("SELECT 1").fetch_one(&pool).await {
            Ok(_) => info!("> database connection warmed"),
            Err(err) => warn!("database warmup failed (will retry on request): {}", err),
        }
    });
}
