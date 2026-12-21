use axum::{
    extract::{Query, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use tracing::error;

use crate::app::AppState;
use crate::middleware::auth::AuthUser;
use crate::utils::id::parse_created_at;

const DEFAULT_PAGE_LIMIT: i64 = 16;

#[derive(Debug, Deserialize)]
pub struct ListFilesQuery {
    pub cursor: Option<String>,
    pub limit: Option<String>,
    pub r#type: Option<String>,
}

#[derive(sqlx::FromRow)]
struct FileRow {
    id: String,
    user_id: String,
    r#type: String,
    display_name: String,
    game: String,
    metadata: Value,
}

pub async fn list_files(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<ListFilesQuery>,
) -> (StatusCode, Json<Value>) {
    let page_size: i64 = match query.limit.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        None => DEFAULT_PAGE_LIMIT,
        Some(raw) => match raw.parse::<i64>() {
            Ok(v) if (1..=100).contains(&v) => v,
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
        Some(t @ ("model" | "gameplay" | "playback")) => Some(t.to_string()),
        Some(_) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "detail": "Invalid file type filter" })),
            );
        }
    };

    let cursor = query
        .cursor
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);

    let db = match state.db() {
        Ok(db) => db,
        Err(msg) => {
            error!("error @module/dashboard/list_files db config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let res = sqlx::query_as::<_, FileRow>(
        "SELECT id, user_id, type, display_name, game, metadata \
         FROM files \
         WHERE user_id = $1 \
           AND ($2::text IS NULL OR type = $2) \
           AND ($3::text IS NULL OR id > $3) \
         ORDER BY id ASC \
         LIMIT $4",
    )
    .bind(&auth.user_id)
    .bind(file_type.as_deref())
    .bind(cursor.as_deref())
    .bind(page_size + 1)
    .fetch_all(db)
    .await;

    let rows = match res {
        Ok(r) => r,
        Err(err) => {
            error!("error @module/dashboard/list_files: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let has_more = (rows.len() as i64) > page_size;
    let take_count = if has_more { page_size as usize } else { rows.len() };
    let items = &rows[..take_count];
    let next_cursor = if has_more {
        items.last().map(|r| r.id.clone())
    } else {
        None
    };

    let files: Vec<Value> = items
        .iter()
        .map(|rec| {
            json!({
                "id": rec.id,
                "user_id": rec.user_id,
                "type": rec.r#type,
                "display_name": rec.display_name,
                "game": rec.game,
                "metadata": rec.metadata,
                "created_at": parse_created_at(&rec.id),
            })
        })
        .collect();

    (
        StatusCode::OK,
        Json(json!({
            "files": files,
            "next_cursor": next_cursor,
            "has_more": has_more,
        })),
    )
}
