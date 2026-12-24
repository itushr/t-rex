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

const MODEL_URL_TTL_SECONDS: u64 = 300;

#[derive(Debug, Deserialize)]
pub struct FetchModelUrlQuery {
    pub id: Option<String>,
    pub file_id: Option<String>,
    pub model_id: Option<String>,
}

#[derive(sqlx::FromRow)]
struct ModelFileRow {
    id: String,
    display_name: String,
    game: String,
    metadata: Value,
}

/// Resolves an authenticated user's model metadata and returns a presigned R2 GET URL.
pub async fn fetch_model_url(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<FetchModelUrlQuery>,
) -> (StatusCode, Json<Value>) {
    let model_id = query
        .id
        .as_deref()
        .or(query.file_id.as_deref())
        .or(query.model_id.as_deref())
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= 64);

    let Some(model_id) = model_id else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "Model id is required" })),
        );
    };

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @module/models/fetch_model_url config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let record = match sqlx::query_as::<_, ModelFileRow>(
        "SELECT id, display_name, game, metadata \
         FROM files \
         WHERE id = $1 AND user_id = $2 AND type = 'model' \
         LIMIT 1",
    )
    .bind(model_id)
    .bind(&auth.user_id)
    .fetch_optional(db)
    .await
    {
        Ok(Some(rec)) => rec,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(json!({ "detail": "Model not found" })),
            );
        }
        Err(err) => {
            error!("error @module/models/fetch_model_url query: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let model_key = record
        .metadata
        .get("model")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .unwrap_or("");
    if model_key.is_empty() {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "detail": "Model artifact not found" })),
        );
    }

    let info = record.metadata.get("info").and_then(|v| v.as_object());
    let model_type = record
        .metadata
        .get("model_type")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown");
    let signed_url = r2.create_presigned_get_url(model_key, MODEL_URL_TTL_SECONDS);

    let arr_field = |k: &str| {
        info.and_then(|m| m.get(k))
            .filter(|v| v.is_array())
            .cloned()
            .unwrap_or_else(|| json!([]))
    };
    let obj_field = |k: &str| {
        info.and_then(|m| m.get(k))
            .filter(|v| v.is_object())
            .cloned()
            .unwrap_or_else(|| json!({}))
    };
    let opt_field = |k: &str| info.and_then(|m| m.get(k)).cloned().unwrap_or(Value::Null);

    (
        StatusCode::OK,
        Json(json!({
            "id": record.id,
            "name": record.id,
            "display_name": record.display_name,
            "model_type": model_type,
            "game_id": record.game,
            "url": signed_url,
            "expires_in": MODEL_URL_TTL_SECONDS,
            "features": arr_field("features"),
            "numeric_features": arr_field("numeric_features"),
            "type_features": arr_field("type_features"),
            "categories": obj_field("categories"),
            "actions": arr_field("actions"),
            "accuracy": opt_field("accuracy"),
            "tries": opt_field("tries"),
            "input_dim": opt_field("input_dim"),
            "layer_shape": opt_field("layer_shape"),
            "telemetry": opt_field("telemetry"),
            "normalization": opt_field("normalization"),
        })),
    )
}
