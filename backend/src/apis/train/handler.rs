use std::collections::BTreeMap;

use axum::{extract::State, http::StatusCode, Json};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tracing::error;

use crate::app::AppState;
use crate::ml::dataset::prepare_dataset_from_csv;
use crate::ml::models::resolve_trainer;
use crate::ml::trainer::TrainHyperparams;
use crate::ml::MlError;
use crate::storage::r2::{R2Client, R2Error};
use crate::utils::id::generate_file_id;
use crate::utils::storage_key::make_r2_key;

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

fn error_response(status: StatusCode, detail: impl Into<String>) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "detail": detail.into() })))
}

/// Executes ML training in-process: fetches dataset CSV from R2, fits & exports ONNX, uploads to R2.
pub async fn execute_training(
    r2: &R2Client,
    req: EngineTrainRequest,
) -> Result<EngineTrainResponse, (StatusCode, Json<Value>)> {
    if req.user_id.trim().is_empty()
        || req.game.trim().is_empty()
        || req.dataset_key.trim().is_empty()
    {
        return Err(error_response(
            StatusCode::BAD_REQUEST,
            "user_id, game, and dataset_key are required",
        ));
    }

    let trainer = resolve_trainer(&req.model_type).map_err(|err| match err {
        MlError::UnsupportedModel(msg) => error_response(StatusCode::BAD_REQUEST, msg),
        other => error_response(StatusCode::BAD_REQUEST, other.to_string()),
    })?;

    let dataset_r2_key = make_r2_key(&req.user_id, &req.game, "datasets", &req.dataset_key);
    let csv_bytes = r2.get_bytes(&dataset_r2_key).await.map_err(|err| match err {
        R2Error::Status { status: 404, .. } => {
            error_response(StatusCode::NOT_FOUND, "Dataset not found in storage")
        }
        other => {
            error!("error @module/train/execute_training fetch dataset: {}", other);
            error_response(StatusCode::BAD_GATEWAY, "Failed to fetch dataset from storage")
        }
    })?;

    let hyperparams = TrainHyperparams {
        max_depth: req.max_depth,
        min_samples_leaf: req.min_samples_leaf,
        min_samples_split: req.min_samples_split,
    };

    let artifact = tokio::task::spawn_blocking(move || -> Result<_, MlError> {
        let prepared = prepare_dataset_from_csv(&csv_bytes)?;
        trainer.train(&prepared, &hyperparams)
    })
    .await
    .map_err(|err| {
        error!("error @module/train/execute_training join: {}", err);
        error_response(StatusCode::INTERNAL_SERVER_ERROR, "Training worker failed")
    })?
    .map_err(|err| match err {
        MlError::Validation(msg) | MlError::Csv(msg) | MlError::UnsupportedModel(msg) => {
            error_response(StatusCode::BAD_REQUEST, msg)
        }
        other => {
            error!("error @module/train/execute_training fit/export: {}", other);
            error_response(StatusCode::INTERNAL_SERVER_ERROR, other.to_string())
        }
    })?;

    let model_id = generate_file_id();
    let model_end_key = format!("{model_id}.onnx");
    let model_r2_key = make_r2_key(&req.user_id, &req.game, "models", &model_end_key);

    if let Err(err) = r2
        .put_bytes(&model_r2_key, artifact.onnx_bytes, "application/octet-stream")
        .await
    {
        error!("error @module/train/execute_training upload onnx: {}", err);
        return Err(error_response(
            StatusCode::BAD_GATEWAY,
            "Failed to upload trained ONNX model",
        ));
    }

    Ok(EngineTrainResponse {
        id: model_id,
        key: model_end_key,
        model_type: artifact.model_type,
        game: req.game,
        accuracy: artifact.accuracy,
        samples: artifact.samples,
        features: artifact.features,
        numeric_features: artifact.numeric_features,
        type_features: artifact.categorical_features,
        categories: artifact.categories,
        actions: artifact.actions,
    })
}

pub async fn train_model(
    State(state): State<AppState>,
    Json(req): Json<EngineTrainRequest>,
) -> Result<(StatusCode, Json<EngineTrainResponse>), (StatusCode, Json<Value>)> {
    let r2 = state.r2().map_err(|msg| {
        error!("error @module/train/train_model r2 config: {}", msg);
        error_response(StatusCode::INTERNAL_SERVER_ERROR, "Storage configuration error")
    })?;
    let res = execute_training(r2, req).await?;
    Ok((StatusCode::OK, Json(res)))
}
