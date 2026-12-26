use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;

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
