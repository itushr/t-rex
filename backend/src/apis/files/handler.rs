use axum::{
    extract::{Query, State},
    http::StatusCode,
    Json,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tracing::error;

use crate::app::AppState;
use crate::db::dashboard::DashboardItem;
use crate::middleware::auth::AuthUser;

const SIGNED_URL_TTL_SECONDS: u64 = 300;
const DEFAULT_LIST_LIMIT: i64 = 25;
const MAX_LIST_LIMIT: i64 = 100;

#[derive(Debug, Deserialize)]
pub struct FetchFileBody {
    pub id: String,
}

#[derive(Debug, Deserialize)]
pub struct ListFilesQuery {
    pub cursor: Option<String>,
    pub limit: Option<String>,
    pub r#type: Option<String>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
struct DashboardListRow {
    id: String,
    display_name: String,
    game: String,
    #[sqlx(rename = "type")]
    #[serde(rename = "type")]
    item_type: String,
    config: Value,
    timestamp: DateTime<Utc>,
}

fn encode_cursor(ts: DateTime<Utc>, id: &str) -> String {
    format!("{}|{}", ts.timestamp_micros(), id)
}

fn decode_cursor(raw: &str) -> Option<(DateTime<Utc>, String)> {
    let (micros_str, id) = raw.split_once('|')?;
    let micros = micros_str.parse::<i64>().ok()?;
    let ts = DateTime::from_timestamp_micros(micros)?;
    if id.is_empty() || id.len() > 64 {
        return None;
    }
    Some((ts, id.to_string()))
}

/// Fetches a user's file metadata/config from `dashboard` and returns a presigned R2 GET URL.
pub async fn fetch_file(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<FetchFileBody>,
) -> (StatusCode, Json<Value>) {
    let file_id = body.id.trim();
    if file_id.is_empty() || file_id.len() > 64 {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "Valid file id is required" })),
        );
    }

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @apis/files/fetch_file config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let row = match sqlx::query_as::<_, DashboardItem>(
        "SELECT id, user_id, display_name, list, game, type, config, key, timestamp \
         FROM dashboard WHERE id = $1 AND user_id = $2 LIMIT 1",
    )
    .bind(file_id)
    .bind(&auth.user_id)
    .fetch_optional(db)
    .await
    {
        Ok(r) => r,
        Err(err) => {
            error!("error @apis/files/fetch_file query: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let Some(item) = row else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "detail": "File not found" })),
        );
    };

    let signed_url = r2.create_presigned_get_url(&item.key, SIGNED_URL_TTL_SECONDS);

    (
        StatusCode::OK,
        Json(json!({
            "id": item.id,
            "user_id": item.user_id,
            "display_name": item.display_name,
            "list": item.list,
            "game": item.game,
            "type": item.item_type,
            "config": item.config,
            "key": item.key,
            "timestamp": item.timestamp,
            "url": signed_url,
            "expires_in": SIGNED_URL_TTL_SECONDS,
        })),
    )
}

/// Lists the authenticated user's latest listed (`list = TRUE`) files with keyset pagination (default 25/page).
pub async fn list_files(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<ListFilesQuery>,
) -> (StatusCode, Json<Value>) {
    let page_size: i64 = match query.limit.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        None => DEFAULT_LIST_LIMIT,
        Some(raw) => match raw.parse::<i64>() {
            Ok(v) if (1..=MAX_LIST_LIMIT).contains(&v) => v,
            _ => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "detail": "limit must be an integer between 1 and 100" })),
                );
            }
        },
    };

    let file_type = match query.r#type.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        None => None,
        Some(t @ ("model" | "dataset")) => Some(t),
        Some(_) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "detail": "Invalid file type filter" })),
            );
        }
    };

    let cursor = match query.cursor.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        None => None,
        Some(raw) => match decode_cursor(raw) {
            Some(c) => Some(c),
            None => {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "detail": "Invalid pagination cursor" })),
                );
            }
        },
    };

    let db = match state.db() {
        Ok(db) => db,
        Err(msg) => {
            error!("error @apis/files/list_files config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let fetch_limit = page_size + 1;
    let query_res = match (file_type, cursor) {
        (None, None) => {
            sqlx::query_as::<_, DashboardListRow>(
                "SELECT id, display_name, game, type, config, timestamp \
                 FROM dashboard \
                 WHERE user_id = $1 AND list = TRUE \
                 ORDER BY timestamp DESC, id DESC \
                 LIMIT $2",
            )
            .bind(&auth.user_id)
            .bind(fetch_limit)
            .fetch_all(db)
            .await
        }
        (None, Some((cursor_ts, cursor_id))) => {
            sqlx::query_as::<_, DashboardListRow>(
                "SELECT id, display_name, game, type, config, timestamp \
                 FROM dashboard \
                 WHERE user_id = $1 AND list = TRUE \
                   AND (timestamp, id) < ($2, $3) \
                 ORDER BY timestamp DESC, id DESC \
                 LIMIT $4",
            )
            .bind(&auth.user_id)
            .bind(cursor_ts)
            .bind(&cursor_id)
            .bind(fetch_limit)
            .fetch_all(db)
            .await
        }
        (Some(ft), None) => {
            sqlx::query_as::<_, DashboardListRow>(
                "SELECT id, display_name, game, type, config, timestamp \
                 FROM dashboard \
                 WHERE user_id = $1 AND type = $2 AND list = TRUE \
                 ORDER BY timestamp DESC, id DESC \
                 LIMIT $3",
            )
            .bind(&auth.user_id)
            .bind(ft)
            .bind(fetch_limit)
            .fetch_all(db)
            .await
        }
        (Some(ft), Some((cursor_ts, cursor_id))) => {
            sqlx::query_as::<_, DashboardListRow>(
                "SELECT id, display_name, game, type, config, timestamp \
                 FROM dashboard \
                 WHERE user_id = $1 AND type = $2 AND list = TRUE \
                   AND (timestamp, id) < ($3, $4) \
                 ORDER BY timestamp DESC, id DESC \
                 LIMIT $5",
            )
            .bind(&auth.user_id)
            .bind(ft)
            .bind(cursor_ts)
            .bind(&cursor_id)
            .bind(fetch_limit)
            .fetch_all(db)
            .await
        }
    };

    let mut rows = match query_res {
        Ok(r) => r,
        Err(err) => {
            error!("error @apis/files/list_files query: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let has_more = (rows.len() as i64) > page_size;
    if has_more {
        rows.truncate(page_size as usize);
    }

    let next_cursor = if has_more {
        rows.last().map(|r| encode_cursor(r.timestamp, &r.id))
    } else {
        None
    };

    (
        StatusCode::OK,
        Json(json!({
            "files": rows,
            "next_cursor": next_cursor,
            "has_more": has_more,
        })),
    )
}
