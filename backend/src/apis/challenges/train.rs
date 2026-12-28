use std::collections::{BTreeMap, HashMap, HashSet};
use std::time::Instant;

use axum::{
    extract::{Path, State},
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::Utc;
use decision_tree::{DecisionTreeClassifier, DecisionTreeConfig};
use game_shared::{DerivedPipeline, DerivedValue};
use immitation_shared::{Dataset, FeatureValue, ImitationModel, ParamValue, Sample};
use random_forest::{RandomForestClassifier, RandomForestConfig};
use serde::Deserialize;
use serde_json::{json, Value};
use tracing::error;

use crate::apis::models::onnx_export::{export_decision_tree_onnx, export_random_forest_onnx};
use crate::app::AppState;
use crate::db::challenge::{find_internal_by_identifier, ChallengeRow};
use crate::db::challenge_file::{
    find_challenge_file_internal, insert_challenge_file, NewChallengeFileParams,
};
use crate::middleware::auth::OptionalAuthUser;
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

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ImitationAlgo {
    DecisionTree,
    RandomForest,
}

impl ImitationAlgo {
    fn parse(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "decision-tree"
            | "decision_tree"
            | "decision_tree_classifier"
            | "descission_tree_classifier"
            | "decisiontree"
            | "dt"
            | "cart" => Some(Self::DecisionTree),
            "random-forest"
            | "random_forest"
            | "random_forest_classifier"
            | "randomforest"
            | "rf" => Some(Self::RandomForest),
            _ => None,
        }
    }

    fn slug(self) -> &'static str {
        match self {
            Self::DecisionTree => "decision-tree",
            Self::RandomForest => "random-forest",
        }
    }

    fn model_type(self) -> &'static str {
        match self {
            Self::DecisionTree => "decision_tree",
            Self::RandomForest => "random_forest",
        }
    }
}

enum TrainedModel {
    DecisionTree(DecisionTreeClassifier),
    RandomForest(RandomForestClassifier),
}

impl TrainedModel {
    fn export_onnx(&self) -> Result<Vec<u8>, String> {
        match self {
            Self::DecisionTree(clf) => export_decision_tree_onnx(clf),
            Self::RandomForest(clf) => export_random_forest_onnx(clf),
        }
    }

    fn params_json(&self) -> Value {
        match self {
            Self::DecisionTree(clf) => serde_json::to_value(&clf.config).unwrap_or(Value::Null),
            Self::RandomForest(clf) => serde_json::to_value(&clf.config).unwrap_or(Value::Null),
        }
    }

    fn classes(&self) -> &[String] {
        match self {
            Self::DecisionTree(clf) => &clf.classes,
            Self::RandomForest(clf) => &clf.classes,
        }
    }

    fn encoder_json(&self) -> Value {
        match self {
            Self::DecisionTree(clf) => serde_json::to_value(&clf.encoder).unwrap_or(Value::Null),
            Self::RandomForest(clf) => serde_json::to_value(&clf.encoder).unwrap_or(Value::Null),
        }
    }

    fn metrics_json(&self, accuracy: f64, samples: usize, elapsed_ms: u128) -> Value {
        match self {
            Self::DecisionTree(clf) => json!({
                "accuracy": accuracy,
                "samples": samples,
                "elapsedMs": elapsed_ms,
                "depth": clf.depth,
                "nodeCount": clf.node_count,
                "leafCount": clf.leaf_count,
                "featureImportances": clf.feature_importances,
            }),
            Self::RandomForest(clf) => json!({
                "accuracy": accuracy,
                "samples": samples,
                "elapsedMs": elapsed_ms,
                "nEstimators": clf.trees.len(),
                "depth": clf.max_depth_reached,
                "nodeCount": clf.total_node_count,
                "leafCount": clf.total_leaf_count,
                "featureImportances": clf.feature_importances,
            }),
        }
    }
}

fn apply_params<M: ImitationModel>(clf: &mut M, params: Option<&Value>, actions: &[String]) {
    if !actions.is_empty() {
        let _ = clf.set_param("actions", ParamValue::StringList(actions.to_vec()));
    }
    let Some(obj) = params.and_then(Value::as_object) else {
        return;
    };
    for (k, v) in obj {
        let parsed = match v {
            Value::Bool(b) => Some(ParamValue::Bool(*b)),
            Value::Number(n) => n.as_f64().filter(|f| f.is_finite()).map(ParamValue::Number),
            Value::String(s) => Some(ParamValue::Text(s.clone())),
            Value::Array(arr) => Some(ParamValue::StringList(
                arr.iter()
                    .filter_map(|x| x.as_str().map(String::from))
                    .collect(),
            )),
            _ => None,
        };
        if let Some(pv) = parsed {
            let _ = clf.set_param(k, pv);
        }
    }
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

fn feature_value_to_derived(v: &FeatureValue) -> DerivedValue {
    match v {
        FeatureValue::Bool(b) => DerivedValue::Bool(*b),
        FeatureValue::Number(n) => DerivedValue::Number(*n),
        FeatureValue::Text(s) => DerivedValue::Text(s.clone()),
    }
}

fn derived_to_feature_value(v: DerivedValue) -> FeatureValue {
    match v {
        DerivedValue::Bool(b) => FeatureValue::Bool(b),
        DerivedValue::Number(n) => FeatureValue::Number(if n.is_finite() { n } else { 0.0 }),
        DerivedValue::Text(s) => FeatureValue::Text(s),
    }
}

fn apply_feature_specs(
    raw_ds: Dataset,
    feature_specs: Option<&Value>,
    requested_features: Option<&[String]>,
    challenge_variables: &Value,
) -> Result<Dataset, String> {
    let has_specs = feature_specs
        .and_then(Value::as_object)
        .map(|m| !m.is_empty())
        .unwrap_or(false);

    if has_specs {
        let specs_json = serde_json::to_string(feature_specs.unwrap())
            .map_err(|e| format!("Invalid feature_specs: {e}"))?;
        let pipeline = DerivedPipeline::from_json(&specs_json)?;

        if let Some(var_obj) = challenge_variables.as_object() {
            if !var_obj.is_empty() {
                let allowed: HashSet<String> = var_obj.keys().cloned().collect();
                pipeline.validate_vars(&allowed, "feature")?;
            }
        }

        let feat_names: Vec<String> = pipeline.keys().into_iter().map(String::from).collect();
        let mut samples = Vec::with_capacity(raw_ds.samples.len());
        for sample in &raw_ds.samples {
            let mut env: HashMap<String, DerivedValue> = sample
                .features
                .iter()
                .map(|(k, v)| (k.clone(), feature_value_to_derived(v)))
                .collect();
            let evaluated = pipeline.eval(&mut env);
            let mut next_features = BTreeMap::new();
            for (name, val) in evaluated {
                next_features.insert(name, derived_to_feature_value(val));
            }
            samples.push(Sample {
                features: next_features,
                action: sample.action.clone(),
            });
        }

        return Ok(Dataset {
            features: feat_names,
            samples,
        });
    }

    if let Some(req) = requested_features {
        let filtered: Vec<String> = req
            .iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty() && raw_ds.features.contains(s))
            .collect();
        if !filtered.is_empty() {
            return Ok(Dataset {
                features: filtered,
                samples: raw_ds.samples,
            });
        }
    }

    Ok(raw_ds)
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

    // Load raw dataset from selected dataset_id, challenge test_dataset_index, or inline samples/csv
    let mut source_dataset_id: Option<String> = None;
    let raw_dataset = if let Some(ref ds_id) = body
        .dataset_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let ds_row = match find_challenge_file_internal(db, &challenge.id, ds_id, &session.user_id)
            .await
        {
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
                return err_res(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "Failed to load test dataset",
                );
            }
        };
        let csv_str = match String::from_utf8(bytes) {
            Ok(s) => s,
            Err(_) => return err_res(StatusCode::BAD_REQUEST, "Test dataset is not valid UTF-8 CSV"),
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
        return err_res(StatusCode::BAD_REQUEST, "Configure at least one feature before training");
    }

    let mut distinct_actions: Vec<String> = Vec::new();
    for s in &dataset.samples {
        if !distinct_actions.iter().any(|a| a == &s.action) {
            distinct_actions.push(s.action.clone());
        }
    }
    distinct_actions.sort();

    let params_clone = body.params.clone();
    let actions_clone = distinct_actions.clone();
    let fit_dataset = dataset.clone();
    let train_start = Instant::now();

    let fit_res = tokio::task::spawn_blocking(move || match algo {
        ImitationAlgo::DecisionTree => {
            let mut clf = DecisionTreeClassifier::new(DecisionTreeConfig::default());
            apply_params(&mut clf, params_clone.as_ref(), &actions_clone);
            let metrics = clf.fit(&fit_dataset)?;
            Ok::<_, String>((TrainedModel::DecisionTree(clf), metrics))
        }
        ImitationAlgo::RandomForest => {
            let mut clf = RandomForestClassifier::new(RandomForestConfig::default());
            apply_params(&mut clf, params_clone.as_ref(), &actions_clone);
            let metrics = clf.fit(&fit_dataset)?;
            Ok::<_, String>((TrainedModel::RandomForest(clf), metrics))
        }
    })
    .await;

    let (trained_model, metrics) = match fit_res {
        Ok(Ok(pair)) => pair,
        Ok(Err(msg)) => return err_res(StatusCode::BAD_REQUEST, &msg),
        Err(_) => {
            return err_res(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Training worker terminated unexpectedly",
            )
        }
    };
    let elapsed_ms = train_start.elapsed().as_millis();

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

    let metrics_json = trained_model.metrics_json(metrics.accuracy, metrics.samples, elapsed_ms);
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
