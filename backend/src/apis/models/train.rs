use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};
use std::time::Duration;

use axum::{
    extract::State,
    http::{HeaderMap, StatusCode, header},
    response::IntoResponse,
    Json,
};
use chrono::Utc;
use serde::Deserialize;
use serde_json::{Value, json};
use tracing::error;
use uuid::Uuid;

use crate::apis::models::save_rl_dto::normalize_slug;
use crate::app::AppState;
use crate::middleware::auth::{AuthUser, OptionalAuthUser};
use crate::modules::datasets::csv::{
    collect_distinct_actions, parse_dataset_input, serialize_dataset_csv,
};
use crate::modules::training::imitation::{
    ImitationAlgo, fit_imitation_model, format_algo_display_name,
};
use crate::storage::r2::R2Client;
use crate::utils::cookies::build_session_cookie;
use crate::utils::guest_session::resolve_or_create_guest_user;
use crate::utils::id::generate_file_id;
use crate::utils::storage_key::make_r2_key;
use crate::ws::protocol::ServerMessage;

#[derive(Debug, Deserialize)]
pub struct TrainImitationBody {
    pub game: Option<String>,
    pub game_id: Option<String>,
    pub model: Option<String>,
    pub model_type: Option<String>,
    pub display_name: Option<String>,
    pub connection_id: Option<String>,
    pub features: Option<Vec<String>>,
    pub feature_specs: Option<Value>,
    pub variables: Option<Value>,
    pub actions: Option<Vec<String>>,
    pub params: Option<Value>,
    pub game_settings: Option<Value>,
    pub samples: Option<Value>,
    pub csv: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct AbortTrainBody {
    pub job_id: String,
}

fn err_res(status: StatusCode, msg: &str) -> (StatusCode, HeaderMap, Json<Value>) {
    (status, HeaderMap::new(), Json(json!({ "detail": msg })))
}

fn format_elapsed(d: Duration) -> String {
    let secs = d.as_secs_f64();
    if secs < 1.0 {
        format!("{} ms", d.as_millis().max(1))
    } else if secs < 60.0 {
        format!("{secs:.2} seconds")
    } else {
        format!("{} seconds", d.as_secs())
    }
}

fn emit_ws(state: &AppState, connection_id: Option<&str>, user_id: &str, msg: ServerMessage) {
    if let Some(cid) = connection_id {
        if state.ws_hub.send_to_connection(cid, msg.clone()) {
            return;
        }
    }
    let _ = state.ws_hub.send_to_user(user_id, msg);
}

#[allow(clippy::too_many_arguments)]
fn emit_step(
    state: &AppState,
    connection_id: Option<&str>,
    user_id: &str,
    job_id: &str,
    step: u8,
    status: &str,
    title: &str,
    lines: Vec<String>,
    error: Option<String>,
) {
    emit_ws(
        state,
        connection_id,
        user_id,
        ServerMessage::new(
            "train.step",
            json!({
                "job_id": job_id,
                "step": step,
                "status": status,
                "title": title,
                "lines": lines,
                "error": error,
            }),
        ),
    );
}

async fn rollback_r2(r2: &R2Client, keys: &[String]) {
    for key in keys {
        if let Err(err) = r2.delete_object(key).await {
            error!("error @apis/models/train rollback r2 delete '{}': {}", key, err);
        }
    }
}

/// Starts an asynchronous, transactional imitation training job and streams step-by-step
/// progress to the user over WebSocket (`/api/ws`).
pub async fn train_model(
    State(state): State<AppState>,
    auth: OptionalAuthUser,
    headers: HeaderMap,
    Json(body): Json<TrainImitationBody>,
) -> impl IntoResponse {
    let Some(game_id) = normalize_slug(body.game.as_deref().or(body.game_id.as_deref())) else {
        return err_res(StatusCode::BAD_REQUEST, "Valid game identifier is required");
    };
    let raw_model = body
        .model
        .as_deref()
        .or(body.model_type.as_deref())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("decision-tree")
        .to_string();

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db.clone(), r2.clone()),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @apis/models/train config: {}", msg);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let session = match resolve_or_create_guest_user(
        &db,
        &state.config.jwt_secret,
        auth.user_id.as_deref(),
    )
    .await
    {
        Ok(s) => s,
        Err(err) => {
            error!("error @apis/models/train session: {}", err);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let job_id = Uuid::new_v4().simple().to_string();
    let connection_id = body
        .connection_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);

    let cancel_flag = state.train_jobs.register(
        job_id.clone(),
        session.user_id.clone(),
        connection_id.clone(),
    );

    let bg_state = state.clone();
    let bg_job_id = job_id.clone();
    let bg_user_id = session.user_id.clone();
    let bg_conn_id = connection_id.clone();
    let bg_game_id = game_id.clone();
    let bg_model = raw_model.clone();

    tokio::spawn(async move {
        run_training_pipeline(
            bg_state,
            db,
            r2,
            bg_job_id.clone(),
            bg_user_id,
            bg_conn_id,
            bg_game_id,
            bg_model,
            body,
            cancel_flag,
        )
        .await;
        state.train_jobs.unregister(&bg_job_id);
    });

    let mut out_headers = HeaderMap::new();
    if let Some(ref tok) = session.token {
        out_headers.insert(header::SET_COOKIE, build_session_cookie(&headers, tok));
    }

    let mut payload = json!({
        "job_id": job_id,
        "user_id": session.user_id,
        "game": game_id,
        "model": raw_model,
    });
    if let (Some(tok), Some(obj)) = (session.token, payload.as_object_mut()) {
        obj.insert("token".into(), Value::String(tok));
    }

    (StatusCode::ACCEPTED, out_headers, Json(payload))
}

/// Aborts an in-flight training job and triggers transactional rollback of staged artifacts.
pub async fn abort_train(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(body): Json<AbortTrainBody>,
) -> (StatusCode, Json<Value>) {
    let job_id = body.job_id.trim();
    if job_id.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "job_id is required" })),
        );
    }
    let cancelled = state
        .train_jobs
        .cancel(job_id, Some(&auth.user_id), None);
    (
        StatusCode::OK,
        Json(json!({ "ok": cancelled, "job_id": job_id })),
    )
}

#[allow(clippy::too_many_arguments)]
async fn run_training_pipeline(
    state: AppState,
    db: sqlx::PgPool,
    r2: R2Client,
    job_id: String,
    user_id: String,
    connection_id: Option<String>,
    game_id: String,
    raw_model: String,
    body: TrainImitationBody,
    cancel_flag: Arc<AtomicBool>,
) {
    let cid = connection_id.as_deref();
    let algo_name = format_algo_display_name(&raw_model);
    let step4_title = format!("Training {algo_name}");
    let mut uploaded_r2_keys: Vec<String> = Vec::new();

    macro_rules! check_abort {
        () => {
            if cancel_flag.load(Ordering::SeqCst) {
                rollback_r2(&r2, &uploaded_r2_keys).await;
                emit_ws(
                    &state,
                    cid,
                    &user_id,
                    ServerMessage::new(
                        "train.aborted",
                        json!({
                            "job_id": job_id,
                            "detail": "Training aborted and rolled back",
                        }),
                    ),
                );
                return;
            }
        };
    }

    // Step 01: Extracting gameplay features
    check_abort!();
    emit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        1,
        "running",
        "Extracting gameplay features",
        vec![],
        None,
    );

    let dataset = match parse_dataset_input(
        body.csv.as_deref(),
        body.samples.as_ref(),
        body.features.as_deref(),
        body.actions.as_deref(),
        false,
    ) {
        Ok(ds) => ds,
        Err(msg) => {
            emit_step(
                &state,
                cid,
                &user_id,
                &job_id,
                1,
                "error",
                "Extracting gameplay features",
                vec![],
                Some(msg.clone()),
            );
            emit_ws(
                &state,
                cid,
                &user_id,
                ServerMessage::new(
                    "train.failed",
                    json!({ "job_id": job_id, "step": 1, "detail": msg }),
                ),
            );
            return;
        }
    };

    let distinct_actions = collect_distinct_actions(&dataset);
    let features_preview = if dataset.features.len() > 6 {
        format!("{}, ...", dataset.features[..6].join(", "))
    } else {
        dataset.features.join(", ")
    };
    emit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        1,
        "done",
        "Extracting gameplay features",
        vec![
            format!("Features: {features_preview}"),
            format!("Actions: {}", distinct_actions.join(", ")),
        ],
        None,
    );

    // Step 02: Building training dataset
    check_abort!();
    emit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        2,
        "running",
        "Building training dataset",
        vec![],
        None,
    );

    let dataset_id = generate_file_id();
    let csv_bytes = serialize_dataset_csv(&dataset);
    let rows_count = dataset.samples.len();
    let cols_count = dataset.features.len() + 1;
    let target_dataset_key =
        make_r2_key(&user_id, &game_id, "datasets", &format!("{dataset_id}.csv"));

    let dataset_r2_key = match r2.put_bytes(&target_dataset_key, csv_bytes, "text/csv").await {
        Ok(k) => {
            uploaded_r2_keys.push(k.clone());
            k
        }
        Err(err) => {
            error!("error @apis/models/train dataset r2 put: {}", err);
            let msg = "Failed to save dataset to storage".to_string();
            emit_step(
                &state,
                cid,
                &user_id,
                &job_id,
                2,
                "error",
                "Building training dataset",
                vec![],
                Some(msg.clone()),
            );
            emit_ws(
                &state,
                cid,
                &user_id,
                ServerMessage::new(
                    "train.failed",
                    json!({ "job_id": job_id, "step": 2, "detail": msg }),
                ),
            );
            return;
        }
    };

    check_abort!();
    emit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        2,
        "done",
        "Building training dataset",
        vec![
            format!("dataset/{dataset_id}"),
            format!("{rows_count} rows, {cols_count} columns of data saved"),
        ],
        None,
    );

    // Step 03: Initializing model environment
    check_abort!();
    emit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        3,
        "running",
        "Initializing model environment",
        vec![],
        None,
    );

    let Some(algo) = ImitationAlgo::parse(&raw_model) else {
        rollback_r2(&r2, &uploaded_r2_keys).await;
        let msg = format!("Couldn't initialize {algo_name}");
        emit_step(
            &state,
            cid,
            &user_id,
            &job_id,
            3,
            "error",
            "Initializing model environment",
            vec![],
            Some(msg.clone()),
        );
        emit_ws(
            &state,
            cid,
            &user_id,
            ServerMessage::new(
                "train.failed",
                json!({ "job_id": job_id, "step": 3, "detail": msg }),
            ),
        );
        return;
    };

    emit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        3,
        "done",
        "Initializing model environment",
        vec![],
        None,
    );

    // Step 04: Training <Algorithm>
    check_abort!();
    emit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        4,
        "running",
        &step4_title,
        vec![],
        None,
    );

    let fit_out = match fit_imitation_model(
        algo,
        dataset.clone(),
        body.params.clone(),
        distinct_actions.clone(),
    )
    .await
    {
        Ok(out) => out,
        Err(msg) => {
            rollback_r2(&r2, &uploaded_r2_keys).await;
            emit_step(
                &state,
                cid,
                &user_id,
                &job_id,
                4,
                "error",
                &step4_title,
                vec![],
                Some(msg.clone()),
            );
            emit_ws(
                &state,
                cid,
                &user_id,
                ServerMessage::new(
                    "train.failed",
                    json!({ "job_id": job_id, "step": 4, "detail": msg }),
                ),
            );
            return;
        }
    };

    let trained_clf = fit_out.model;
    let metrics = fit_out.metrics;
    let train_elapsed = format_elapsed(fit_out.elapsed);

    check_abort!();
    emit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        4,
        "done",
        &step4_title,
        vec![format!("completed in {train_elapsed}")],
        None,
    );

    // Step 05: Evaluating trained model
    check_abort!();
    emit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        5,
        "running",
        "Evaluating trained model",
        vec![],
        None,
    );

    let accuracy_pct = metrics.accuracy * 100.0;
    let eval_lines = vec![
        format!("accuracy : {accuracy_pct:.2}%"),
        trained_clf.eval_summary_line(),
    ];

    emit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        5,
        "done",
        "Evaluating trained model",
        eval_lines,
        None,
    );

    // Step 06: Saving trained model
    check_abort!();
    emit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        6,
        "running",
        "Saving trained model",
        vec![],
        None,
    );

    let model_id = generate_file_id();
    let model_bytes = match trained_clf.export_onnx() {
        Ok(b) => b,
        Err(err) => {
            rollback_r2(&r2, &uploaded_r2_keys).await;
            let msg = format!("Failed to export trained model to ONNX: {err}");
            emit_step(
                &state,
                cid,
                &user_id,
                &job_id,
                6,
                "error",
                "Saving trained model",
                vec![],
                Some(msg.clone()),
            );
            emit_ws(
                &state,
                cid,
                &user_id,
                ServerMessage::new(
                    "train.failed",
                    json!({ "job_id": job_id, "step": 6, "detail": msg }),
                ),
            );
            return;
        }
    };

    let target_model_key =
        make_r2_key(&user_id, &game_id, "models", &format!("{model_id}.onnx"));
    let model_r2_key = match r2
        .put_bytes(&target_model_key, model_bytes, "application/octet-stream")
        .await
    {
        Ok(k) => {
            uploaded_r2_keys.push(k.clone());
            k
        }
        Err(err) => {
            error!("error @apis/models/train model r2 put: {}", err);
            rollback_r2(&r2, &uploaded_r2_keys).await;
            let msg = "Failed to upload trained model to storage".to_string();
            emit_step(
                &state,
                cid,
                &user_id,
                &job_id,
                6,
                "error",
                "Saving trained model",
                vec![],
                Some(msg.clone()),
            );
            emit_ws(
                &state,
                cid,
                &user_id,
                ServerMessage::new(
                    "train.failed",
                    json!({ "job_id": job_id, "step": 6, "detail": msg }),
                ),
            );
            return;
        }
    };

    check_abort!();

    let now_ts = Utc::now().timestamp();
    let dataset_display_name = format!("dataset_{game_id}_{now_ts}");
    let model_display_name = body
        .display_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(128).collect::<String>())
        .unwrap_or_else(|| format!("{}_{game_id}_{now_ts}", algo.model_type()));

    let dataset_config = json!({
        "rows": rows_count,
        "columns": cols_count,
        "variables": body.variables,
        "features": dataset.features,
        "featureSpecs": body.feature_specs,
        "actions": distinct_actions,
        "gameSettings": body.game_settings,
    });

    let model_config = json!({
        "model": algo.slug(),
        "modelType": algo.model_type(),
        "learningType": "imitation",
        "format": "onnx",
        "datasetId": dataset_id,
        "datasetKey": dataset_r2_key,
        "params": trained_clf.params_json(),
        "classes": trained_clf.classes(),
        "encoder": trained_clf.encoder_json(),
        "variables": body.variables,
        "features": dataset.features,
        "featureSpecs": body.feature_specs,
        "actions": distinct_actions,
        "gameSettings": body.game_settings,
        "metrics": trained_clf.metrics_json(metrics.accuracy, metrics.samples, None),
    });

    let tx_outcome: Result<bool, sqlx::Error> = async {
        let mut tx = db.begin().await?;
        sqlx::query(
            "INSERT INTO dashboard (id, user_id, display_name, list, game, type, config, key) \
             VALUES ($1, $2, $3, TRUE, $4, 'dataset', $5, $6)",
        )
        .bind(&dataset_id)
        .bind(&user_id)
        .bind(&dataset_display_name)
        .bind(&game_id)
        .bind(&dataset_config)
        .bind(&dataset_r2_key)
        .execute(&mut *tx)
        .await?;

        sqlx::query(
            "INSERT INTO dashboard (id, user_id, display_name, list, game, type, config, key) \
             VALUES ($1, $2, $3, TRUE, $4, 'model', $5, $6)",
        )
        .bind(&model_id)
        .bind(&user_id)
        .bind(&model_display_name)
        .bind(&game_id)
        .bind(&model_config)
        .bind(&model_r2_key)
        .execute(&mut *tx)
        .await?;

        if cancel_flag.load(Ordering::SeqCst) {
            tx.rollback().await?;
            return Ok(false);
        }

        tx.commit().await?;
        Ok(true)
    }
    .await;

    match tx_outcome {
        Ok(true) => {
            emit_step(
                &state,
                cid,
                &user_id,
                &job_id,
                6,
                "done",
                "Saving trained model",
                vec![format!("model/{model_id}")],
                None,
            );
            emit_ws(
                &state,
                cid,
                &user_id,
                ServerMessage::new(
                    "train.completed",
                    json!({
                        "job_id": job_id,
                        "dataset_id": dataset_id,
                        "model_id": model_id,
                        "accuracy": metrics.accuracy,
                        "samples": metrics.samples,
                    }),
                ),
            );
        }
        Ok(false) => {
            rollback_r2(&r2, &uploaded_r2_keys).await;
            emit_ws(
                &state,
                cid,
                &user_id,
                ServerMessage::new(
                    "train.aborted",
                    json!({
                        "job_id": job_id,
                        "detail": "Training aborted and rolled back",
                    }),
                ),
            );
        }
        Err(err) => {
            error!("error @apis/models/train db tx: {}", err);
            rollback_r2(&r2, &uploaded_r2_keys).await;
            let msg = "Failed to save records to database".to_string();
            emit_step(
                &state,
                cid,
                &user_id,
                &job_id,
                6,
                "error",
                "Saving trained model",
                vec![],
                Some(msg.clone()),
            );
            emit_ws(
                &state,
                cid,
                &user_id,
                ServerMessage::new(
                    "train.failed",
                    json!({ "job_id": job_id, "step": 6, "detail": msg }),
                ),
            );
        }
    }
}
