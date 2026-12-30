use axum::{
    extract::{Path, State},
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::Utc;
use immitation_shared::Dataset;
use serde::Deserialize;
use serde_json::{json, Value};
use tracing::error;

use crate::app::AppState;
use crate::db::challenge::{find_internal_by_identifier, ChallengeRow};
use crate::db::challenge_file::{
    find_challenge_file_internal, insert_challenge_file, NewChallengeFileParams,
};
use crate::middleware::auth::OptionalAuthUser;
use crate::modules::datasets::csv::collect_distinct_actions;
use crate::modules::datasets::features::apply_feature_specs;
use crate::modules::training::imitation::{fit_imitation_model, ImitationAlgo};
use crate::utils::cookies::build_session_cookie;
use crate::utils::guest_session::resolve_or_create_guest_user;
use crate::utils::id::generate_file_id;
use crate::utils::storage_key::make_r2_key;

const MODEL_URL_TTL_SECONDS: u64 = 300;

#[derive(Debug, Deserialize)]
pub struct TrainChallengeImitationBody {
    pub dataset_id: Option<String>,
    pub test_dataset_index: Option<usize>,
    pub samples: Option<Value>,
    pub csv: Option<String>,
    pub model: Option<String>,
    pub display_name: Option<String>,
    pub features: Option<Vec<String>>,
    pub feature_specs: Option<Value>,
    pub actions: Option<Vec<String>>,
    pub params: Option<Value>,
    pub game_settings: Option<Value>,
}

fn is_model_allowed_by_challenge(challenge: &ChallengeRow, algo: ImitationAlgo) -> bool {
    let Some(arr) = challenge.models.as_array() else {
        return true;
    };
    if arr.is_empty() {
        return true;
    }
    arr.iter()
        .filter_map(Value::as_str)
        .filter_map(ImitationAlgo::parse)
        .any(|allowed| allowed == algo)
}

/// `POST /api/challenges/{id}/train`
/// Trains an imitation model on the selected challenge dataset, uploads the ONNX artifact to R2,
/// stores the model record in `challenge_files`, and returns the model metadata + presigned URL.
pub async fn train_challenge_model(
    State(state): State<AppState>,
    auth: OptionalAuthUser,
    headers: HeaderMap,
    Path(identifier): Path<String>,
    Json(body): Json<TrainChallengeImitationBody>,
) -> impl IntoResponse {
    let err_res = |status: StatusCode, msg: &str| {
        (status, HeaderMap::new(), Json(json!({ "detail": msg })))
    };

    let clean_id = identifier.trim();
    if clean_id.is_empty() || clean_id.len() > 128 {
        return err_res(StatusCode::BAD_REQUEST, "Valid challenge id or slug is required");
    }

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @apis/challenges/train config: {}", msg);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let challenge = match find_internal_by_identifier(db, clean_id).await {
        Ok(Some(c)) => c,
        Ok(None) => return err_res(StatusCode::NOT_FOUND, "Challenge not found"),
        Err(err) => {
            error!("error @apis/challenges/train challenge lookup: {}", err);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    if challenge.challenge_type != "immitation" {
        return err_res(
            StatusCode::BAD_REQUEST,
            "Imitation training endpoint is only supported for immitation challenges",
        );
    }

    let raw_model = body
        .model
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or_else(|| {
            challenge
                .models
                .as_array()
                .and_then(|arr| arr.first())
                .and_then(Value::as_str)
        })
        .unwrap_or("decision-tree");

    let Some(algo) = ImitationAlgo::parse(raw_model) else {
        return err_res(
            StatusCode::BAD_REQUEST,
            &format!("Unsupported imitation model '{raw_model}'"),
        );
    };

    if !is_model_allowed_by_challenge(&challenge, algo) {
        return err_res(
            StatusCode::BAD_REQUEST,
            &format!("Model '{raw_model}' is not allowed for this challenge"),
        );
    }

    let session = match resolve_or_create_guest_user(
        db,
        &state.config.jwt_secret,
        auth.user_id.as_deref(),
    )
    .await
    {
        Ok(s) => s,
        Err(err) => {
            error!("error @apis/challenges/train session: {}", err);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let mut source_dataset_id: Option<String> = None;
    let raw_dataset = if let Some(ds_id) = body
        .dataset_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let ds_row =
            match find_challenge_file_internal(db, &challenge.id, ds_id, &session.user_id).await {
                Ok(Some(r)) if r.file_type == "dataset" => r,
                Ok(_) => return err_res(StatusCode::NOT_FOUND, "Selected dataset not found"),
                Err(err) => {
                    error!("error @apis/challenges/train dataset lookup: {}", err);
                    return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
                }
            };
        source_dataset_id = Some(ds_row.id.clone());
        let bytes = match r2.get_bytes(&ds_row.key).await {
            Ok(b) => b,
            Err(err) => {
                error!("error @apis/challenges/train r2 get dataset: {}", err);
                return err_res(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "Failed to download dataset from storage",
                );
            }
        };
        let csv_str = match String::from_utf8(bytes) {
            Ok(s) => s,
            Err(_) => return err_res(StatusCode::BAD_REQUEST, "Dataset file is not valid UTF-8 CSV"),
        };
        match Dataset::from_csv(&csv_str, None, None) {
            Ok(ds) => ds,
            Err(e) => return err_res(StatusCode::BAD_REQUEST, &e),
        }
    } else if let Some(idx) = body.test_dataset_index {
        let Some(test_arr) = challenge.test_datasets.as_array() else {
            return err_res(StatusCode::BAD_REQUEST, "Challenge has no test datasets");
        };
        let Some(entry) = test_arr.get(idx).and_then(Value::as_object) else {
            return err_res(StatusCode::NOT_FOUND, "Selected test dataset not found");
        };
        let key = entry
            .get("key")
            .and_then(Value::as_str)
            .map(str::trim)
            .unwrap_or("");
        if key.is_empty() {
            return err_res(
                StatusCode::BAD_REQUEST,
                "Selected test dataset has no recording uploaded yet. Record a dataset with '+' in Datasets.",
            );
        }
        let bytes = match r2.get_bytes(key).await {
            Ok(b) => b,
            Err(err) => {
                error!("error @apis/challenges/train r2 get test dataset: {}", err);
                return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Failed to load test dataset");
            }
        };
        let csv_str = match String::from_utf8(bytes) {
            Ok(s) => s,
            Err(_) => {
                return err_res(StatusCode::BAD_REQUEST, "Test dataset is not valid UTF-8 CSV")
            }
        };
        match Dataset::from_csv(&csv_str, None, None) {
            Ok(ds) => ds,
            Err(e) => return err_res(StatusCode::BAD_REQUEST, &e),
        }
    } else if let Some(ref csv_raw) = body.csv {
        match Dataset::from_csv(csv_raw, None, None) {
            Ok(ds) => ds,
            Err(e) => return err_res(StatusCode::BAD_REQUEST, &e),
        }
    } else if let Some(ref samples_val) = body.samples {
        match Dataset::from_json_value(samples_val) {
            Ok(ds) => ds,
            Err(e) => return err_res(StatusCode::BAD_REQUEST, &e),
        }
    } else {
        return err_res(
            StatusCode::BAD_REQUEST,
            "Select a recorded dataset first (click '+' in Datasets to record gameplay)",
        );
    };

    let mut dataset = match apply_feature_specs(
        raw_dataset,
        body.feature_specs.as_ref(),
        body.features.as_deref(),
        &challenge.variables,
    ) {
        Ok(ds) => ds,
        Err(msg) => return err_res(StatusCode::BAD_REQUEST, &msg),
    };

    if let Some(ref allowed_actions) = body.actions {
        if !allowed_actions.is_empty() {
            dataset
                .samples
                .retain(|s| allowed_actions.iter().any(|a| a == &s.action));
        }
    }

    if dataset.samples.is_empty() {
        return err_res(
            StatusCode::BAD_REQUEST,
            "No valid samples remain after applying selected actions",
        );
    }
    if dataset.features.is_empty() {
        return err_res(
            StatusCode::BAD_REQUEST,
            "Configure at least one feature before training",
        );
    }

    let distinct_actions = collect_distinct_actions(&dataset);

    let fit_out = match fit_imitation_model(
        algo,
        dataset.clone(),
        body.params.clone(),
        distinct_actions.clone(),
    )
    .await
    {
        Ok(out) => out,
        Err(msg) => return err_res(StatusCode::BAD_REQUEST, &msg),
    };

    let trained_model = fit_out.model;
    let metrics = fit_out.metrics;
    let elapsed_ms = fit_out.elapsed.as_millis();

    let model_bytes = match trained_model.export_onnx() {
        Ok(b) => b,
        Err(err) => {
            error!("error @apis/challenges/train onnx export: {}", err);
            return err_res(
                StatusCode::INTERNAL_SERVER_ERROR,
                &format!("Failed to export trained model to ONNX: {err}"),
            );
        }
    };

    let model_id = generate_file_id();
    let category = format!("challenges/{}/models", challenge.id);
    let target_key = make_r2_key(
        &session.user_id,
        &challenge.game,
        &category,
        &format!("{model_id}.onnx"),
    );

    let model_r2_key = match r2
        .put_bytes(&target_key, model_bytes, "application/octet-stream")
        .await
    {
        Ok(k) => k,
        Err(err) => {
            error!("error @apis/challenges/train r2 put model: {}", err);
            return err_res(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Failed to save trained model to storage",
            );
        }
    };

    let now_ts = Utc::now().timestamp();
    let display_name = body
        .display_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(128).collect::<String>())
        .unwrap_or_else(|| format!("{}_{now_ts}", algo.model_type()));

    let metrics_json =
        trained_model.metrics_json(metrics.accuracy, metrics.samples, Some(elapsed_ms));
    let model_config = json!({
        "model": algo.slug(),
        "modelType": algo.model_type(),
        "learningType": "imitation",
        "format": "onnx",
        "datasetId": source_dataset_id,
        "params": trained_model.params_json(),
        "classes": trained_model.classes(),
        "encoder": trained_model.encoder_json(),
        "features": dataset.features,
        "featureSpecs": body.feature_specs,
        "actions": distinct_actions,
        "gameSettings": body.game_settings,
        "metrics": metrics_json,
    });

    let inserted = match insert_challenge_file(
        db,
        NewChallengeFileParams {
            id: model_id,
            challenge_id: challenge.id,
            user_id: session.user_id.clone(),
            display_name,
            game: challenge.game,
            file_type: "model".to_string(),
            config: model_config,
            key: model_r2_key.clone(),
        },
    )
    .await
    {
        Ok(f) => f,
        Err(err) => {
            error!("error @apis/challenges/train db insert: {}", err);
            let _ = r2.delete_object(&model_r2_key).await;
            return err_res(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Failed to save trained model record",
            );
        }
    };

    let signed_url = r2.create_presigned_get_url(&model_r2_key, MODEL_URL_TTL_SECONDS);

    let mut out_headers = HeaderMap::new();
    if let Some(ref tok) = session.token {
        out_headers.insert(header::SET_COOKIE, build_session_cookie(&headers, tok));
    }

    let mut payload = json!({
        "file": inserted,
        "url": signed_url,
        "expires_in": MODEL_URL_TTL_SECONDS,
        "metrics": metrics_json,
        "user_id": session.user_id,
    });
    if let (Some(tok), Some(obj)) = (session.token, payload.as_object_mut()) {
        obj.insert("token".into(), Value::String(tok));
    }

    (StatusCode::CREATED, out_headers, Json(payload))
}
