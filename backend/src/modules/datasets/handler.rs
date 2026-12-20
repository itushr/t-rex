use axum::{extract::State, http::StatusCode, Json};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use tracing::error;

use crate::app::AppState;
use crate::middleware::auth::AuthUser;
use crate::utils::csv::{serialize_samples_to_csv, summarize_dataset_csv};
use crate::utils::game::{infer_game_name, normalize_game_name};
use crate::utils::id::generate_file_id;
use crate::utils::storage_key::make_r2_key;

#[derive(Debug, Deserialize)]
pub struct ExtractDatasetBody {
    pub game_id: Option<String>,
    pub game: Option<String>,
    pub csv: Option<String>,
    pub samples: Option<Vec<Map<String, Value>>>,
    pub selected_features: Option<Vec<String>>,
    pub start_idx: Option<usize>,
    pub end_idx: Option<usize>,
}

/// Stores an extracted dataset CSV in R2, tracks it in `unused_datasets`, and returns the opaque key.
pub async fn extract_dataset(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<ExtractDatasetBody>,
) -> (StatusCode, Json<Value>) {
    let has_csv = body.csv.as_deref().map(|s| !s.trim().is_empty()).unwrap_or(false);
    let has_samples = body.samples.as_ref().map(|s| !s.is_empty()).unwrap_or(false);
    if !has_csv && !has_samples {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "Dataset csv or non-empty samples is required" })),
        );
    }

    let explicit_game = body.game_id.as_deref().or(body.game.as_deref());
    let game_id = if let Some(g) = explicit_game.filter(|s| !s.trim().is_empty()) {
        match normalize_game_name(Some(g)) {
            Ok(id) => id,
            Err(msg) => return (StatusCode::BAD_REQUEST, Json(json!({ "detail": msg }))),
        }
    } else if let Some(samples) = body.samples.as_deref().filter(|s| !s.is_empty()) {
        match infer_game_name(samples, None) {
            Ok(id) => id,
            Err(msg) => return (StatusCode::BAD_REQUEST, Json(json!({ "detail": msg }))),
        }
    } else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "game_id is required when uploading CSV directly" })),
        );
    };

    let (csv_content, features, samples_count) = if has_csv {
        let raw_csv = body.csv.as_deref().unwrap_or("");
        match summarize_dataset_csv(raw_csv) {
            Ok(summary) => (summary.csv, summary.features, summary.samples_count),
            Err(msg) => return (StatusCode::BAD_REQUEST, Json(json!({ "detail": msg }))),
        }
    } else {
        let raw_samples = body.samples.as_deref().unwrap_or(&[]);
        let start = body.start_idx.unwrap_or(0).min(raw_samples.len());
        let end = body.end_idx.unwrap_or(raw_samples.len()).min(raw_samples.len());
        let sliced = if start < end { &raw_samples[start..end] } else { &[] };
        if sliced.is_empty() {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "detail": "Sliced dataset cannot be empty" })),
            );
        }

        let summary = serialize_samples_to_csv(sliced, body.selected_features.as_deref());
        if summary.features.is_empty() {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "detail": "Dataset must contain at least one feature column" })),
            );
        }
        (summary.csv, summary.features, sliced.len())
    };

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @module/datasets/extract_dataset config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let user_exists: Option<(String,)> = match sqlx::query_as("SELECT id FROM users WHERE id = $1")
        .bind(&auth.user_id)
        .fetch_optional(db)
        .await
    {
        Ok(row) => row,
        Err(err) => {
            error!("error @module/datasets/extract_dataset user lookup: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    if user_exists.is_none() {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "detail": "Unauthenticated" })),
        );
    }

    let dataset_id = generate_file_id();
    let end_key = format!("{dataset_id}.csv");
    let target_key = make_r2_key(&auth.user_id, &game_id, "datasets", &end_key);

    let r2_key = match r2.put_bytes(&target_key, csv_content.into_bytes(), "text/csv").await {
        Ok(key) => key,
        Err(err) => {
            error!("error @module/datasets/extract_dataset r2 put: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let insert_res = sqlx::query(
        "INSERT INTO unused_datasets (id, key, user_id, game, r2_key) VALUES ($1, $2, $3, $4, $5)",
    )
    .bind(&dataset_id)
    .bind(&end_key)
    .bind(&auth.user_id)
    .bind(&game_id)
    .bind(&r2_key)
    .execute(db)
    .await;

    if let Err(err) = insert_res {
        if let Err(cleanup_err) = r2.delete_object(&r2_key).await {
            error!("error @module/datasets/extract_dataset cleanup: {}", cleanup_err);
        }
        error!("error @module/datasets/extract_dataset insert: {}", err);
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "detail": "Internal server error" })),
        );
    }

    (
        StatusCode::CREATED,
        Json(json!({
            "key": end_key,
            "game": game_id,
            "samples_count": samples_count,
            "features": features,
        })),
    )
}
