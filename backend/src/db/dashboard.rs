use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::{PgPool, Type};

pub const DASHBOARD_SCHEMA_SQL: &str = include_str!("../../migrations/001_create_dashboard.sql");

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[sqlx(type_name = "varchar", rename_all = "lowercase")]
#[serde(rename_all = "lowercase")]
pub enum DashboardItemType {
    Dataset,
    Model,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct DashboardItem {
    pub id: String,
    pub user_id: String,
    pub display_name: String,
    pub list: bool,
    pub game: String,
    #[sqlx(rename = "type")]
    #[serde(rename = "type")]
    pub item_type: String,
    pub config: Value,
    pub key: String,
    pub timestamp: DateTime<Utc>,
}

/// Ensures the `dashboard` table and its indexes exist in Postgres.
pub async fn ensure_dashboard_table(pool: &PgPool) -> Result<(), sqlx::Error> {
    for stmt in DASHBOARD_SCHEMA_SQL.split(';') {
        let sql = stmt.trim();
        if !sql.is_empty() {
            sqlx::query(sql).execute(pool).await?;
        }
    }
    Ok(())
}
