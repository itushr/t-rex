use sqlx::postgres::PgPoolOptions;
use std::time::Duration;

const DASHBOARD_SCHEMA_SQL: &str = include_str!("../../migrations/001_create_dashboard.sql");

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    let database_url = std::env::var("DATABASE_URL")?;

    let pool = PgPoolOptions::new()
        .max_connections(2)
        .acquire_timeout(Duration::from_secs(15))
        .connect(&database_url)
        .await?;

    for stmt in DASHBOARD_SCHEMA_SQL.split(';') {
        let sql = stmt.trim();
        if !sql.is_empty() {
            sqlx::query(sql).execute(&pool).await?;
        }
    }

    let cols: Vec<(String, String, String, Option<String>)> = sqlx::query_as(
        "SELECT column_name, data_type, is_nullable, column_default \
         FROM information_schema.columns \
         WHERE table_schema = 'public' AND table_name = 'dashboard' \
         ORDER BY ordinal_position",
    )
    .fetch_all(&pool)
    .await?;

    println!("=== dashboard columns ===");
    for (name, dtype, nullable, def) in cols {
        println!("  {name:<14} {dtype:<26} nullable={nullable:<3} default={}", def.as_deref().unwrap_or("-"));
    }

    let idxs: Vec<(String, String)> = sqlx::query_as(
        "SELECT indexname, indexdef FROM pg_indexes \
         WHERE schemaname = 'public' AND tablename = 'dashboard' \
         ORDER BY indexname",
    )
    .fetch_all(&pool)
    .await?;

    println!("=== dashboard indexes ===");
    for (name, def) in idxs {
        println!("  {name}: {def}");
    }

    Ok(())
}
