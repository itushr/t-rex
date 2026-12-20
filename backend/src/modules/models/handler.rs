use axum::{
    extract::{Query, State},
    http::StatusCode,
    Json,
};
use chrono::Utc;
use serde::Deserialize;
use serde_json::{json, Value};
use tracing::error;

use crate::app::AppState;
use crate::middleware::auth::AuthUser;
use crate::modules::train::handler::{execute_training, EngineTrainRequest};
use crate::utils::game::normalize_game_name;
use crate::utils::model::normalize_train_model_type;
use crate::utils::storage_key::make_r2_key;

const MODEL_URL_TTL_SECONDS: u64 = 300;

#[derive(Debug, Deserialize)]
pub struct FetchModelUrlQuery {
    pub id: Option<String>,
    pub file_id: Option<String>,
    pub model_id: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct TrainModelBody {
    pub dataset_key: String,
    pub game_id: Option<String>,
    pub game: Option<String>,
    pub model_type: Option<String>,
    pub model_name: Option<String>,
    pub gameplay_id: Option<String>,
    pub max_depth: Option<u16>,
    pub min_samples_leaf: Option<usize>,
    pub min_samples_split: Option<usize>,
}

#[derive(sqlx::FromRow)]
struct ModelFileRow {
    id: String,
    display_name: String,
    game: String,
    metadata: Value,
}

#[derive(sqlx::FromRow)]
struct UnusedDatasetRow {
    game: String,
    r2_key: String,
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

/// Validates model support, runs in-process Rust ONNX training, registers model in DB, clears `unused_datasets`.
pub async fn train_model(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<TrainModelBody>,
) -> (StatusCode, Json<Value>) {
    let dataset_key = body.dataset_key.trim();
    if dataset_key.is_empty() || dataset_key.len() > 128 {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "dataset_key is required" })),
        );
    }

    if let Some(d) = body.max_depth {
        if !(1..=100).contains(&d) {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "detail": "max_depth must be between 1 and 100" })),
            );
        }
    }
    if let Some(l) = body.min_samples_leaf {
        if !(1..=1000).contains(&l) {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "detail": "min_samples_leaf must be between 1 and 1000" })),
            );
        }
    }
    if let Some(s) = body.min_samples_split {
        if !(2..=1000).contains(&s) {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "detail": "min_samples_split must be between 2 and 1000" })),
            );
        }
    }

    let raw_model_type = body.model_type.as_deref().unwrap_or("decision_tree");
    let model_type = match normalize_train_model_type(Some(raw_model_type)) {
        Ok(m) => m,
        Err(msg) => return (StatusCode::BAD_REQUEST, Json(json!({ "detail": msg }))),
    };

    let raw_game = body.game_id.as_deref().or(body.game.as_deref());
    let explicit_game = match raw_game.map(str::trim).filter(|s| !s.is_empty()) {
        Some(g) => match normalize_game_name(Some(g)) {
            Ok(norm) => Some(norm),
            Err(msg) => return (StatusCode::BAD_REQUEST, Json(json!({ "detail": msg }))),
        },
        None => None,
    };

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @module/models/train_model config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let user_fut = sqlx::query_as::<_, (String,)>("SELECT id FROM users WHERE id = $1")
        .bind(&auth.user_id)
        .fetch_optional(db);
    let unused_fut = sqlx::query_as::<_, UnusedDatasetRow>(
        "SELECT game, r2_key FROM unused_datasets WHERE key = $1 AND user_id = $2 LIMIT 1",
    )
    .bind(dataset_key)
    .bind(&auth.user_id)
    .fetch_optional(db);

    let (user_res, unused_res) = tokio::join!(user_fut, unused_fut);

    let user = match user_res {
        Ok(u) => u,
        Err(err) => {
            error!("error @module/models/train_model user lookup: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };
    if user.is_none() {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "detail": "Unauthenticated" })),
        );
    }

    let unused_dataset = match unused_res {
        Ok(u) => u,
        Err(err) => {
            error!("error @module/models/train_model unused lookup: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let Some(game_id) = explicit_game.or_else(|| unused_dataset.as_ref().map(|u| u.game.clone()))
    else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "game_id is required" })),
        );
    };

    let engine_result = match execute_training(
        r2,
        EngineTrainRequest {
            user_id: auth.user_id.clone(),
            game: game_id.clone(),
            dataset_key: dataset_key.to_string(),
            model_type,
            max_depth: body.max_depth,
            min_samples_leaf: body.min_samples_leaf,
            min_samples_split: body.min_samples_split,
        },
    )
    .await
    {
        Ok(res) => res,
        Err(err_resp) => return err_resp,
    };

    let model_r2_key = make_r2_key(&auth.user_id, &game_id, "models", &engine_result.key);
    let dataset_r2_key = unused_dataset
        .as_ref()
        .map(|u| u.r2_key.clone())
        .unwrap_or_else(|| make_r2_key(&auth.user_id, &game_id, "datasets", dataset_key));

    let raw_name = body.model_name.as_deref().unwrap_or("").trim();
    let display_name: String = if raw_name.is_empty() {
        format!("model_{}", Utc::now().timestamp())
    } else {
        raw_name.chars().take(128).collect()
    };

    let metadata = json!({
        "model": model_r2_key,
        "pickle": null,
        "dataset": dataset_r2_key,
        "model_type": engine_result.model_type,
        "info": {
            "accuracy": engine_result.accuracy,
            "features": engine_result.features,
            "numeric_features": engine_result.numeric_features,
            "type_features": engine_result.type_features,
            "categories": engine_result.categories,
            "actions": engine_result.actions,
            "samples": engine_result.samples,
            "gameplay_id": body.gameplay_id,
        },
    });

    let tx_result: Result<(), sqlx::Error> = async {
        let mut tx = db.begin().await?;
        sqlx::query(
            "INSERT INTO files (id, user_id, type, display_name, game, metadata) \
             VALUES ($1, $2, 'model', $3, $4, $5)",
        )
        .bind(&engine_result.id)
        .bind(&auth.user_id)
        .bind(&display_name)
        .bind(&game_id)
        .bind(&metadata)
        .execute(&mut *tx)
        .await?;

        sqlx::query("DELETE FROM unused_datasets WHERE key = $1 AND user_id = $2")
            .bind(dataset_key)
            .bind(&auth.user_id)
            .execute(&mut *tx)
            .await?;

        tx.commit().await
    }
    .await;

    if let Err(err) = tx_result {
        if let Err(cleanup_err) = r2.delete_object(&model_r2_key).await {
            error!("error @module/models/train_model cleanup: {}", cleanup_err);
        }
        error!("error @module/models/train_model transaction: {}", err);
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "detail": "Internal server error" })),
        );
    }

    (
        StatusCode::CREATED,
        Json(json!({
            "id": engine_result.id,
            "model_name": engine_result.id,
            "display_name": display_name,
            "game": game_id,
            "accuracy": engine_result.accuracy,
            "samples": engine_result.samples,
            "features": engine_result.features,
            "actions": engine_result.actions,
            "model_type": engine_result.model_type,
            "key": engine_result.key,
            "metadata": metadata,
        })),
    )
}
