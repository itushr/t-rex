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
use sqlx::PgPool;
use tracing::error;

use crate::app::AppState;
use crate::db::challenge::{find_internal_by_identifier, ChallengeRow};
use crate::db::challenge_file::{
    find_challenge_file_internal, insert_challenge_file, ChallengeFilePublic,
    NewChallengeFileParams,
};
use crate::middleware::auth::OptionalAuthUser;
use crate::modules::datasets::csv::collect_distinct_actions;
use crate::modules::datasets::features::apply_feature_specs;
use crate::modules::training::imitation::{fit_imitation_model, ImitationAlgo};
use crate::modules::training::reinforcement::{fit_rl_model, RlAlgo, RlTrainInput};
use crate::storage::r2::R2Client;
use crate::utils::cookies::build_session_cookie;
use crate::utils::guest_session::resolve_or_create_guest_user;
use crate::utils::id::generate_file_id;
use crate::utils::storage_key::make_r2_key;

const MODEL_URL_TTL_SECONDS: u64 = 300;

#[derive(Debug, Clone, Deserialize)]
pub struct TrainChallengeImitationBody {
    pub dataset_id: Option<String>,
    pub test_dataset_index: Option<usize>,
    pub samples: Option<Value>,
    pub csv: Option<String>,
    pub model: Option<String>,
    pub display_name: Option<String>,
    pub features: Option<Vec<String>>,
    pub feature_specs: Option<Value>,
    pub states: Option<Value>,
    pub rewards: Option<Value>,
    pub actions: Option<Vec<String>>,
    pub params: Option<Value>,
    pub game_settings: Option<Value>,
}

fn is_rl_model_allowed_by_challenge(challenge: &ChallengeRow, algo: RlAlgo) -> bool {
    let Some(arr) = challenge.models.as_array() else {
        return true;
    };
    if arr.is_empty() {
        return true;
    }
    arr.iter()
        .filter_map(Value::as_str)
        .filter_map(RlAlgo::parse)
        .any(|allowed| allowed == algo)
}

fn extract_challenge_allowed_vars(challenge: &ChallengeRow) -> Option<Vec<String>> {
    let obj = challenge.variables.as_object()?;
    if obj.is_empty() {
        return None;
    }
    Some(obj.keys().cloned().collect())
}

pub struct TrainedChallengeArtifact {
    pub file: ChallengeFilePublic,
    pub model_config: Value,
    pub model_bytes: Vec<u8>,
    pub signed_url: String,
    pub metrics: Value,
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

/// Loads the requested dataset, evaluates `feature_specs`, fits an imitation classifier,
/// exports ONNX bytes, uploads to R2, and persists the record in `challenge_files`.
pub async fn train_and_persist_imitation(
    db: &PgPool,
    r2: &R2Client,
    challenge: &ChallengeRow,
    user_id: &str,
    body: &TrainChallengeImitationBody,
) -> Result<TrainedChallengeArtifact, (StatusCode, String)> {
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

    let algo = ImitationAlgo::parse(raw_model).ok_or_else(|| {
        (
            StatusCode::BAD_REQUEST,
            format!("Unsupported imitation model '{raw_model}'"),
        )
    })?;

    if !is_model_allowed_by_challenge(challenge, algo) {
        return Err((
            StatusCode::BAD_REQUEST,
            format!("Model '{raw_model}' is not allowed for this challenge"),
        ));
    }

    let mut source_dataset_id: Option<String> = None;
    let raw_dataset = if let Some(ds_id) = body
        .dataset_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let ds_row = find_challenge_file_internal(db, &challenge.id, ds_id, user_id)
            .await
            .map_err(|err| {
                error!("error @apis/challenges/train dataset lookup: {}", err);
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "Internal server error".to_string(),
                )
            })?
            .filter(|r| r.file_type == "dataset")
            .ok_or_else(|| {
                (
                    StatusCode::NOT_FOUND,
                    "Selected dataset not found".to_string(),
                )
            })?;

        source_dataset_id = Some(ds_row.id.clone());
        let bytes = r2.get_bytes(&ds_row.key).await.map_err(|err| {
            error!("error @apis/challenges/train r2 get dataset: {}", err);
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                "Failed to download dataset from storage".to_string(),
            )
        })?;
        let csv_str = String::from_utf8(bytes).map_err(|_| {
            (
                StatusCode::BAD_REQUEST,
                "Dataset file is not valid UTF-8 CSV".to_string(),
            )
        })?;
        Dataset::from_csv(&csv_str, None, None).map_err(|e| (StatusCode::BAD_REQUEST, e))?
    } else if let Some(idx) = body.test_dataset_index {
        let test_arr = challenge.test_datasets.as_array().ok_or_else(|| {
            (
                StatusCode::BAD_REQUEST,
                "Challenge has no test datasets".to_string(),
            )
        })?;
        let entry = test_arr
            .get(idx)
            .and_then(Value::as_object)
            .ok_or_else(|| {
                (
                    StatusCode::NOT_FOUND,
                    "Selected test dataset not found".to_string(),
                )
            })?;
        let key = entry
            .get("key")
            .and_then(Value::as_str)
            .map(str::trim)
            .unwrap_or("");
        if key.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                "Selected test dataset has no recording uploaded yet. Record a dataset with '+' in Datasets.".to_string(),
            ));
        }
        let bytes = r2.get_bytes(key).await.map_err(|err| {
            error!("error @apis/challenges/train r2 get test dataset: {}", err);
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                "Failed to load test dataset".to_string(),
            )
        })?;
        let csv_str = String::from_utf8(bytes).map_err(|_| {
            (
                StatusCode::BAD_REQUEST,
                "Test dataset is not valid UTF-8 CSV".to_string(),
            )
        })?;
        Dataset::from_csv(&csv_str, None, None).map_err(|e| (StatusCode::BAD_REQUEST, e))?
    } else if let Some(ref csv_raw) = body.csv {
        Dataset::from_csv(csv_raw, None, None).map_err(|e| (StatusCode::BAD_REQUEST, e))?
    } else if let Some(ref samples_val) = body.samples {
        Dataset::from_json_value(samples_val).map_err(|e| (StatusCode::BAD_REQUEST, e))?
    } else {
        return Err((
            StatusCode::BAD_REQUEST,
            "Select a recorded dataset first (click '+' in Datasets to record gameplay)".to_string(),
        ));
    };

    let mut dataset = apply_feature_specs(
        raw_dataset,
        body.feature_specs.as_ref(),
        body.features.as_deref(),
        &challenge.variables,
    )
    .map_err(|msg| (StatusCode::BAD_REQUEST, msg))?;

    if let Some(ref allowed_actions) = body.actions {
        if !allowed_actions.is_empty() {
            dataset
                .samples
                .retain(|s| allowed_actions.iter().any(|a| a == &s.action));
        }
    }

    if dataset.samples.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            "No valid samples remain after applying selected actions".to_string(),
        ));
    }
    if dataset.features.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            "Configure at least one feature before training".to_string(),
        ));
    }

    let distinct_actions = collect_distinct_actions(&dataset);

    let fit_out = fit_imitation_model(
        algo,
        dataset.clone(),
        body.params.clone(),
        distinct_actions.clone(),
    )
    .await
    .map_err(|msg| (StatusCode::BAD_REQUEST, msg))?;

    let trained_model = fit_out.model;
    let metrics = fit_out.metrics;
    let elapsed_ms = fit_out.elapsed.as_millis();

    let model_bytes = trained_model.export_onnx().map_err(|err| {
        error!("error @apis/challenges/train onnx export: {}", err);
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Failed to export trained model to ONNX: {err}"),
        )
    })?;

    let model_id = generate_file_id();
    let category = format!("challenges/{}/models", challenge.id);
    let target_key = make_r2_key(
        user_id,
        &challenge.game,
        &category,
        &format!("{model_id}.onnx"),
    );

    let model_r2_key = r2
        .put_bytes(&target_key, model_bytes.clone(), "application/octet-stream")
        .await
        .map_err(|err| {
            error!("error @apis/challenges/train r2 put model: {}", err);
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                "Failed to save trained model to storage".to_string(),
            )
        })?;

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

    let inserted = insert_challenge_file(
        db,
        NewChallengeFileParams {
            id: model_id,
            challenge_id: challenge.id.clone(),
            user_id: user_id.to_string(),
            display_name,
            game: challenge.game.clone(),
            file_type: "model".to_string(),
            config: model_config.clone(),
            key: model_r2_key.clone(),
        },
    )
    .await
    .map_err(|err| {
        error!("error @apis/challenges/train db insert: {}", err);
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            "Failed to save trained model record".to_string(),
        )
    });

    let inserted = match inserted {
        Ok(f) => f,
        Err(e) => {
            let _ = r2.delete_object(&model_r2_key).await;
            return Err(e);
        }
    };

    let signed_url = r2.create_presigned_get_url(&model_r2_key, MODEL_URL_TTL_SECONDS);

    Ok(TrainedChallengeArtifact {
        file: inserted,
        model_config,
        model_bytes,
        signed_url,
        metrics: metrics_json,
    })
}

/// Trains a reinforcement learning model headlessly inside the challenge `training_time_limit`,
/// exports the artifact (`.json` for Q-Learning, `.onnx` for DQN), uploads it to R2, and
/// stores the record in `challenge_files`.
pub async fn train_and_persist_reinforcement(
    db: &PgPool,
    r2: &R2Client,
    challenge: &ChallengeRow,
    user_id: &str,
    body: &TrainChallengeImitationBody,
) -> Result<TrainedChallengeArtifact, (StatusCode, String)> {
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
        .unwrap_or("q-learning");

    let algo = RlAlgo::parse(raw_model).ok_or_else(|| {
        (
            StatusCode::BAD_REQUEST,
            format!("Unsupported reinforcement model '{raw_model}'"),
        )
    })?;

    if !is_rl_model_allowed_by_challenge(challenge, algo) {
        return Err((
            StatusCode::BAD_REQUEST,
            format!("Model '{raw_model}' is not allowed for this challenge"),
        ));
    }

    let limits = challenge.execution_limits();
    let allowed_variables = extract_challenge_allowed_vars(challenge);
    let actions = body.actions.clone().unwrap_or_default();
    let params = body.params.clone().unwrap_or_else(|| json!({}));
    let states = body.states.clone();
    let rewards = body.rewards.clone();
    let game_settings = body.game_settings.clone();
    let game_id = challenge.game.clone();
    let train_limit = limits.training_time_limit;

    let out = tokio::task::spawn_blocking(move || {
        fit_rl_model(RlTrainInput {
            game_id,
            algo,
            actions,
            params,
            allowed_variables,
            states,
            rewards,
            game_settings,
            training_time_limit: train_limit,
            tick_ms: None,
            seed: Some(42),
        })
    })
    .await
    .map_err(|err| {
        error!("error @apis/challenges/train rl join: {}", err);
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            "RL training task failed unexpectedly".to_string(),
        )
    })?
    .map_err(|msg| (StatusCode::BAD_REQUEST, msg))?;

    let model_id = generate_file_id();
    let category = format!("challenges/{}/models", challenge.id);
    let ext = out.format;
    let content_type = if ext == "onnx" {
        "application/octet-stream"
    } else {
        "application/json"
    };
    let target_key = make_r2_key(
        user_id,
        &challenge.game,
        &category,
        &format!("{model_id}.{ext}"),
    );

    let model_r2_key = r2
        .put_bytes(&target_key, out.artifact_bytes.clone(), content_type)
        .await
        .map_err(|err| {
            error!("error @apis/challenges/train r2 put rl model: {}", err);
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                "Failed to save trained model to storage".to_string(),
            )
        })?;

    let now_ts = Utc::now().timestamp();
    let display_name = body
        .display_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(128).collect::<String>())
        .unwrap_or_else(|| format!("{}_{now_ts}", algo.save_model_type()));

    let metrics_json = json!({
        "episodes": out.episodes,
        "total_steps": out.total_steps,
        "best_score": out.best_score,
        "avg_score": out.avg_score,
        "last_scores": out.last_scores,
        "elapsed_ms": out.elapsed_ms,
    });

    let mut config_obj = serde_json::Map::new();
    config_obj.insert("model".into(), Value::String(algo.canonical_name().into()));
    config_obj.insert(
        "modelType".into(),
        Value::String(algo.save_model_type().into()),
    );
    config_obj.insert("stateType".into(), Value::String(algo.state_type().into()));
    config_obj.insert("learningType".into(), Value::String("reinforcement".into()));
    config_obj.insert("format".into(), Value::String(out.format.into()));
    config_obj.insert(
        "params".into(),
        body.params.clone().unwrap_or_else(|| json!({})),
    );
    config_obj.insert("actions".into(), json!(out.actions));
    config_obj.insert("classes".into(), json!(out.actions));
    config_obj.insert("variables".into(), challenge.variables.clone());
    config_obj.insert("states".into(), out.resolved_states);
    config_obj.insert("rewards".into(), out.resolved_rewards);
    config_obj.insert("gameSettings".into(), out.resolved_game_settings);
    config_obj.insert("rl".into(), json!({ "tickMs": out.tick_ms }));
    config_obj.insert("metrics".into(), metrics_json.clone());
    if let Some(ref enc) = out.state_encoder {
        config_obj.insert("stateEncoder".into(), json!(enc));
    }
    if let Some(dim) = out.input_dim {
        config_obj.insert("inputDim".into(), json!(dim));
    }
    if let Some(ref shape) = out.layer_shape {
        config_obj.insert("layerShape".into(), json!(shape));
    }
    let model_config = Value::Object(config_obj);

    let inserted = insert_challenge_file(
        db,
        NewChallengeFileParams {
            id: model_id,
            challenge_id: challenge.id.clone(),
            user_id: user_id.to_string(),
            display_name,
            game: challenge.game.clone(),
            file_type: "model".to_string(),
            config: model_config.clone(),
            key: model_r2_key.clone(),
        },
    )
    .await
    .map_err(|err| {
        error!("error @apis/challenges/train db insert rl: {}", err);
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            "Failed to save trained model record".to_string(),
        )
    });

    let inserted = match inserted {
        Ok(f) => f,
        Err(e) => {
            let _ = r2.delete_object(&model_r2_key).await;
            return Err(e);
        }
    };

    let signed_url = r2.create_presigned_get_url(&model_r2_key, MODEL_URL_TTL_SECONDS);

    Ok(TrainedChallengeArtifact {
        file: inserted,
        model_config,
        model_bytes: out.artifact_bytes,
        signed_url,
        metrics: metrics_json,
    })
}

/// `POST /api/challenges/{id}/train`
/// Trains an imitation or reinforcement model from the challenge workspace configuration,
/// uploads the artifact to R2, stores the record in `challenge_files`, and returns a presigned URL.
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

    let trained = match challenge.challenge_type.as_str() {
        "immitation" => {
            train_and_persist_imitation(db, r2, &challenge, &session.user_id, &body).await
        }
        "reinforcement" => {
            train_and_persist_reinforcement(db, r2, &challenge, &session.user_id, &body).await
        }
        other => {
            return err_res(
                StatusCode::BAD_REQUEST,
                &format!("Unsupported challenge type '{other}'"),
            );
        }
    };

    let trained = match trained {
        Ok(t) => t,
        Err((status, msg)) => return err_res(status, &msg),
    };

    let mut out_headers = HeaderMap::new();
    if let Some(ref tok) = session.token {
        out_headers.insert(header::SET_COOKIE, build_session_cookie(&headers, tok));
    }

    let mut payload = json!({
        "file": trained.file,
        "url": trained.signed_url,
        "expires_in": MODEL_URL_TTL_SECONDS,
        "metrics": trained.metrics,
        "user_id": session.user_id,
    });
    if let (Some(tok), Some(obj)) = (session.token, payload.as_object_mut()) {
        obj.insert("token".into(), Value::String(tok));
    }

    (StatusCode::CREATED, out_headers, Json(payload))
}
