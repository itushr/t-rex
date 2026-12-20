use axum::{
    extract::State,
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::Utc;
use serde::Deserialize;
use serde_json::{json, Map, Value};
use tracing::error;

use crate::app::AppState;
use crate::middleware::auth::OptionalAuthUser;
use crate::utils::cookies::build_session_cookie;
use crate::utils::csv::serialize_samples_to_csv;
use crate::utils::game::infer_game_name;
use crate::utils::guest_session::resolve_or_create_guest_user;
use crate::utils::id::generate_file_id;
use crate::utils::storage_key::make_r2_key;

#[derive(Debug, Deserialize)]
pub struct SaveGameplayBody {
    pub name: Option<String>,
    pub display_name: Option<String>,
    pub game_id: Option<String>,
    pub game: Option<String>,
    pub samples: Vec<Map<String, Value>>,
}

pub async fn save_gameplay(
    State(state): State<AppState>,
    auth: OptionalAuthUser,
    headers: HeaderMap,
    Json(body): Json<SaveGameplayBody>,
) -> impl IntoResponse {
    if body.samples.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            HeaderMap::new(),
            Json(json!({ "detail": "Cannot save empty gameplay" })),
        );
    }

    let explicit_game = body.game_id.as_deref().or(body.game.as_deref());
    let game_id = match infer_game_name(&body.samples, explicit_game) {
        Ok(g) => g,
        Err(msg) => {
            return (
                StatusCode::BAD_REQUEST,
                HeaderMap::new(),
                Json(json!({ "detail": msg })),
            );
        }
    };

    let summary = serialize_samples_to_csv(&body.samples, None);
    if summary.columns.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            HeaderMap::new(),
            Json(json!({ "detail": "Gameplay samples contain no fields" })),
        );
    }

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @module/gameplay/save_gameplay config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                HeaderMap::new(),
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let session = match resolve_or_create_guest_user(
        db,
        &state.config.jwt_secret,
        auth.user_id.as_deref(),
    )
    .await
    {
        Ok(s) => s,
        Err(err) => {
            error!("error @module/gameplay/save_gameplay session: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                HeaderMap::new(),
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let file_id = generate_file_id();
    let target_key = make_r2_key(&session.user_id, &game_id, "gameplays", &format!("{file_id}.csv"));

    let r2_key = match r2.put_bytes(&target_key, summary.csv.into_bytes(), "text/csv").await {
        Ok(k) => k,
        Err(err) => {
            error!("error @module/gameplay/save_gameplay r2 put: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                HeaderMap::new(),
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let raw_name = body
        .name
        .as_deref()
        .or(body.display_name.as_deref())
        .unwrap_or("")
        .trim();
    let fallback_name = format!("gameplay_{}", Utc::now().timestamp());
    let display_name: String = if raw_name.is_empty() {
        fallback_name
    } else {
        raw_name.chars().take(128).collect()
    };

    let metadata = json!({
        "gameplay": r2_key,
        "info": {
            "features": summary.features,
            "actions": summary.actions,
            "samples_count": body.samples.len(),
        },
    });

    let insert_res = sqlx::query(
        "INSERT INTO files (id, user_id, type, display_name, game, metadata) \
         VALUES ($1, $2, 'gameplay', $3, $4, $5)",
    )
    .bind(&file_id)
    .bind(&session.user_id)
    .bind(&display_name)
    .bind(&game_id)
    .bind(&metadata)
    .execute(db)
    .await;

    if let Err(err) = insert_res {
        if let Err(cleanup_err) = r2.delete_object(&r2_key).await {
            error!("error @module/gameplay/save_gameplay cleanup: {}", cleanup_err);
        }
        error!("error @module/gameplay/save_gameplay insert: {}", err);
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            HeaderMap::new(),
            Json(json!({ "detail": "Internal server error" })),
        );
    }

    let mut out_headers = HeaderMap::new();
    let mut payload = json!({
        "id": file_id,
        "name": file_id,
        "user_id": session.user_id,
        "display_name": display_name,
        "game": game_id,
        "samples_count": body.samples.len(),
        "metadata": metadata,
    });

    if let Some(tok) = session.token {
        out_headers.insert(header::SET_COOKIE, build_session_cookie(&headers, &tok));
        if let Some(obj) = payload.as_object_mut() {
            obj.insert("token".to_string(), Value::String(tok));
        }
    }

    (StatusCode::CREATED, out_headers, Json(payload))
}
