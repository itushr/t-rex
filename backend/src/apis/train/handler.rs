use std::collections::BTreeMap;

use axum::{extract::State, http::StatusCode, Json};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::app::AppState;
use crate::storage::r2::R2Client;

#[derive(Debug, Deserialize)]
pub struct EngineTrainRequest {
    pub user_id: String,
    pub game: String,
    pub dataset_key: String,
    pub model_type: String,
    pub max_depth: Option<u16>,
    pub min_samples_leaf: Option<usize>,
    pub min_samples_split: Option<usize>,
}

#[derive(Debug, Serialize)]
pub struct EngineTrainResponse {
    pub id: String,
    pub key: String,
    pub model_type: String,
    pub game: String,
    pub accuracy: f64,
    pub samples: usize,
    pub features: Vec<String>,
    pub numeric_features: Vec<String>,
    pub type_features: Vec<String>,
    pub categories: BTreeMap<String, Vec<String>>,
    pub actions: Vec<String>,
}

pub async fn execute_training(
    _r2: &R2Client,
    _req: EngineTrainRequest,
) -> Result<EngineTrainResponse, (StatusCode, Json<Value>)> {
    Err((
        StatusCode::NOT_IMPLEMENTED,
        Json(json!({ "detail": "In-process ML trainer module is not enabled" })),
    ))
}

pub async fn train_model(
    State(state): State<AppState>,
    Json(req): Json<EngineTrainRequest>,
) -> Result<(StatusCode, Json<EngineTrainResponse>), (StatusCode, Json<Value>)> {
    let r2 = state.r2().map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "detail": "Storage configuration error" })),
        )
    })?;
    let res = execute_training(r2, req).await?;
    Ok((StatusCode::OK, Json(res)))
}
