use sqlx::postgres::PgPoolOptions;
use std::time::Duration;

const MIGRATIONS: &[(&str, &str)] = &[
    (
        "001_create_dashboard.sql",
        include_str!("../../migrations/001_create_dashboard.sql"),
    ),
    (
        "002_create_challenges.sql",
        include_str!("../../migrations/002_create_challenges.sql"),
    ),
    (
        "003_update_challenge_datasets.sql",
        include_str!("../../migrations/003_update_challenge_datasets.sql"),
    ),
    (
        "004_create_challenge_files.sql",
        include_str!("../../migrations/004_create_challenge_files.sql"),
    ),
    (
        "005_add_challenge_limits.sql",
        include_str!("../../migrations/005_add_challenge_limits.sql"),
    ),
];

const TABLES_TO_INSPECT: &[&str] = &["dashboard", "challenges", "challenge_files"];

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    let database_url = std::env::var("DATABASE_URL")?;

    let pool = PgPoolOptions::new()
        .max_connections(2)
        .acquire_timeout(Duration::from_secs(15))
        .connect(&database_url)
        .await?;

    for (name, sql_file) in MIGRATIONS {
        println!("Applying migration: {name}");
        for stmt in sql_file.split(';') {
            let sql = stmt.trim();
            if !sql.is_empty() {
                sqlx::query(sql).execute(&pool).await?;
            }
        }
    }

    for table in TABLES_TO_INSPECT {
        let cols: Vec<(String, String, String, Option<String>)> = sqlx::query_as(
            "SELECT column_name, data_type, is_nullable, column_default \
             FROM information_schema.columns \
             WHERE table_schema = 'public' AND table_name = $1 \
             ORDER BY ordinal_position",
        )
        .bind(table)
        .fetch_all(&pool)
        .await?;

        println!("=== {table} columns ===");
        for (name, dtype, nullable, def) in cols {
            println!(
                "  {name:<18} {dtype:<26} nullable={nullable:<3} default={}",
                def.as_deref().unwrap_or("-")
            );
        }

        let idxs: Vec<(String, String)> = sqlx::query_as(
            "SELECT indexname, indexdef FROM pg_indexes \
             WHERE schemaname = 'public' AND tablename = $1 \
             ORDER BY indexname",
        )
        .bind(table)
        .fetch_all(&pool)
        .await?;

        println!("=== {table} indexes ===");
        for (name, def) in idxs {
            println!("  {name}: {def}");
        }
    }

    Ok(())
}
