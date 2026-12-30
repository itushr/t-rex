use std::time::Instant;

use axum::{
    extract::{Path, State},
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use tracing::error;
use uuid::Uuid;

use crate::apis::challenges::train::{
    train_and_persist_imitation, train_and_persist_reinforcement, TrainChallengeImitationBody,
};
use crate::app::AppState;
use crate::db::challenge::{find_internal_by_identifier, ChallengeRow};
use crate::db::challenge_file::find_challenge_file_internal;
use crate::middleware::auth::OptionalAuthUser;
use crate::modules::challenges::ChallengeExecutionLimits;
use crate::modules::simulation::autoplay::{
    simulate_artifact, simulate_artifact_with_events, SimulationError, SimulationEvent,
    SimulationLimits,
};
use crate::utils::cookies::build_session_cookie;
use crate::utils::guest_session::resolve_or_create_guest_user;
use crate::ws::protocol::ServerMessage;

#[derive(Debug, Clone, Deserialize)]
pub struct EvaluateChallengeBody {
    pub connection_id: Option<String>,
    pub model_file_id: Option<String>,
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

impl EvaluateChallengeBody {
    fn as_train_imitation_body(&self) -> TrainChallengeImitationBody {
        TrainChallengeImitationBody {
            dataset_id: self.dataset_id.clone(),
            test_dataset_index: self.test_dataset_index,
            samples: self.samples.clone(),
            csv: self.csv.clone(),
            model: self.model.clone(),
            display_name: self.display_name.clone(),
            features: self.features.clone(),
            feature_specs: self.feature_specs.clone(),
            states: self.states.clone(),
            rewards: self.rewards.clone(),
            actions: self.actions.clone(),
            params: self.params.clone(),
            game_settings: self.game_settings.clone(),
        }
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

fn emit_submit_step(
    state: &AppState,
    connection_id: Option<&str>,
    user_id: &str,
    job_id: &str,
    step_id: &str,
    status: &str,
    active: &str,
    done: &str,
    chips: Vec<Value>,
) {
    emit_ws(
        state,
        connection_id,
        user_id,
        ServerMessage::new(
            "challenge.submit.step",
            json!({
                "job_id": job_id,
                "id": step_id,
                "status": status,
                "active": active,
                "done": done,
                "chips": chips,
            }),
        ),
    );
}

fn sim_err_msg(err: SimulationError) -> String {
    match err {
        SimulationError::BadRequest(m)
        | SimulationError::Unsupported(m)
        | SimulationError::Internal(m) => m,
    }
}

/// `POST /api/challenges/{id}/test`
/// Trains a model from the challenge configuration, simulates 1 gameplay constrained by
/// `gameplay_time_limit`, and returns the resulting score & model metadata.
pub async fn run_test_challenge(
    State(state): State<AppState>,
    auth: OptionalAuthUser,
    headers: HeaderMap,
    Path(identifier): Path<String>,
    Json(body): Json<EvaluateChallengeBody>,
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
            error!("error @apis/challenges/evaluate/test config: {}", msg);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let challenge = match find_internal_by_identifier(db, clean_id).await {
        Ok(Some(c)) => c,
        Ok(None) => return err_res(StatusCode::NOT_FOUND, "Challenge not found"),
        Err(err) => {
            error!("error @apis/challenges/evaluate/test challenge lookup: {}", err);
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
            error!("error @apis/challenges/evaluate/test session: {}", err);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let limits = challenge.execution_limits();
    let started_at = Instant::now();

    let (model_file, mut sim_config, policy_bytes, signed_url, metrics) =
        match challenge.challenge_type.as_str() {
            "immitation" => {
                let train_req = body.as_train_imitation_body();
                match train_and_persist_imitation(db, r2, &challenge, &session.user_id, &train_req)
                    .await
                {
                    Ok(t) => (t.file, t.model_config, t.model_bytes, t.signed_url, t.metrics),
                    Err((status, msg)) => return err_res(status, &msg),
                }
            }
            "reinforcement" => {
                let train_req = body.as_train_imitation_body();
                match train_and_persist_reinforcement(
                    db,
                    r2,
                    &challenge,
                    &session.user_id,
                    &train_req,
                )
                .await
                {
                    Ok(t) => (t.file, t.model_config, t.model_bytes, t.signed_url, t.metrics),
                    Err((status, msg)) => return err_res(status, &msg),
                }
            }
            other => {
                return err_res(
                    StatusCode::BAD_REQUEST,
                    &format!("Unsupported challenge type '{other}'"),
                );
            }
        };

    if let Some(obj) = sim_config.as_object_mut() {
        if let Some(gs) = &body.game_settings {
            obj.insert("gameSettings".into(), gs.clone());
        }
    }

    let sim_res = match simulate_artifact(
        &challenge.game,
        sim_config,
        policy_bytes,
        SimulationLimits {
            time_limit: limits.gameplay_time_limit,
            episodes_limit: 1,
            per_episode_time_limit: true,
        },
        None,
    )
    .await
    {
        Ok(r) => r,
        Err(err) => return err_res(StatusCode::BAD_REQUEST, &sim_err_msg(err)),
    };

    let score = sim_res.scores.first().copied().unwrap_or(0);
    let elapsed_ms = started_at.elapsed().as_millis() as u64;

    let mut out_headers = HeaderMap::new();
    if let Some(ref tok) = session.token {
        out_headers.insert(header::SET_COOKIE, build_session_cookie(&headers, tok));
    }

    let mut payload = json!({
        "file": model_file,
        "url": signed_url,
        "metrics": metrics,
        "score": score,
        "scores": sim_res.scores,
        "limiting": sim_res.limiting,
        "gameplay_time_limit": limits.gameplay_time_limit.as_secs(),
        "elapsed_ms": elapsed_ms,
        "user_id": session.user_id,
    });
    if let (Some(tok), Some(obj)) = (session.token, payload.as_object_mut()) {
        obj.insert("token".into(), Value::String(tok));
    }

    (StatusCode::OK, out_headers, Json(payload))
}

/// `POST /api/challenges/{id}/submit`
/// Starts an asynchronous submission evaluation: trains/loads the model, plays `play_count`
/// independent gameplays constrained by `gameplay_time_limit`, and streams per-run updates
/// and scores over WebSocket for the `Thinking` UI.
pub async fn submit_challenge(
    State(state): State<AppState>,
    auth: OptionalAuthUser,
    headers: HeaderMap,
    Path(identifier): Path<String>,
    Json(body): Json<EvaluateChallengeBody>,
) -> impl IntoResponse {
    let err_res = |status: StatusCode, msg: &str| {
        (status, HeaderMap::new(), Json(json!({ "detail": msg })))
    };

    let clean_id = identifier.trim();
    if clean_id.is_empty() || clean_id.len() > 128 {
        return err_res(StatusCode::BAD_REQUEST, "Valid challenge id or slug is required");
    }

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db.clone(), r2.clone()),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @apis/challenges/evaluate/submit config: {}", msg);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let challenge = match find_internal_by_identifier(&db, clean_id).await {
        Ok(Some(c)) => c,
        Ok(None) => return err_res(StatusCode::NOT_FOUND, "Challenge not found"),
        Err(err) => {
            error!("error @apis/challenges/evaluate/submit challenge lookup: {}", err);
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
            error!("error @apis/challenges/evaluate/submit session: {}", err);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let limits: ChallengeExecutionLimits = challenge.execution_limits();
    let job_id = Uuid::new_v4().simple().to_string();
    let connection_id = body
        .connection_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned);

    let bg_state = state.clone();
    let bg_job_id = job_id.clone();
    let bg_user_id = session.user_id.clone();
    let bg_conn_id = connection_id.clone();

    tokio::spawn(async move {
        run_submission_pipeline(
            bg_state,
            db,
            r2,
            challenge,
            limits,
            bg_job_id,
            bg_user_id,
            bg_conn_id,
            body,
        )
        .await;
    });

    let mut out_headers = HeaderMap::new();
    if let Some(ref tok) = session.token {
        out_headers.insert(header::SET_COOKIE, build_session_cookie(&headers, tok));
    }

    let mut payload = json!({
        "job_id": job_id,
        "play_count": limits.play_count,
        "gameplay_time_limit": limits.gameplay_time_limit.as_secs(),
        "training_time_limit": limits.training_time_limit.as_secs(),
        "user_id": session.user_id,
    });
    if let (Some(tok), Some(obj)) = (session.token, payload.as_object_mut()) {
        obj.insert("token".into(), Value::String(tok));
    }

    (StatusCode::ACCEPTED, out_headers, Json(payload))
}

#[allow(clippy::too_many_arguments)]
async fn run_submission_pipeline(
    state: AppState,
    db: sqlx::PgPool,
    r2: crate::storage::r2::R2Client,
    challenge: ChallengeRow,
    limits: ChallengeExecutionLimits,
    job_id: String,
    user_id: String,
    connection_id: Option<String>,
    body: EvaluateChallengeBody,
) {
    let cid = connection_id.as_deref();
    let started_at = Instant::now();

    // Step 1: Prepare / train model
    emit_submit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        "prepare_model",
        "active",
        "Preparing and training model",
        "Model ready",
        vec![],
    );

    let (model_file, mut sim_config, policy_bytes) = if let Some(ref model_file_id) = body
        .model_file_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let row = match find_challenge_file_internal(&db, &challenge.id, model_file_id, &user_id)
            .await
        {
            Ok(Some(r)) if r.file_type == "model" => r,
            Ok(_) => {
                let detail = "Selected model file not found".to_string();
                emit_submit_step(
                    &state,
                    cid,
                    &user_id,
                    &job_id,
                    "prepare_model",
                    "error",
                    "Preparing model",
                    &detail,
                    vec![],
                );
                emit_ws(
                    &state,
                    cid,
                    &user_id,
                    ServerMessage::new(
                        "challenge.submit.failed",
                        json!({ "job_id": job_id, "detail": detail }),
                    ),
                );
                return;
            }
            Err(err) => {
                error!("error @apis/challenges/evaluate load model: {}", err);
                let detail = "Failed to load model record".to_string();
                emit_ws(
                    &state,
                    cid,
                    &user_id,
                    ServerMessage::new(
                        "challenge.submit.failed",
                        json!({ "job_id": job_id, "detail": detail }),
                    ),
                );
                return;
            }
        };

        let bytes = match r2.get_bytes(&row.key).await {
            Ok(b) => b,
            Err(err) => {
                error!("error @apis/challenges/evaluate r2 model: {}", err);
                let detail = "Failed to download model artifact".to_string();
                emit_ws(
                    &state,
                    cid,
                    &user_id,
                    ServerMessage::new(
                        "challenge.submit.failed",
                        json!({ "job_id": job_id, "detail": detail }),
                    ),
                );
                return;
            }
        };

        let cfg = row.config.clone();
        (row.into(), cfg, bytes)
    } else if challenge.challenge_type == "immitation"
        || challenge.challenge_type == "reinforcement"
    {
        let train_req = body.as_train_imitation_body();
        let train_res = if challenge.challenge_type == "immitation" {
            train_and_persist_imitation(&db, &r2, &challenge, &user_id, &train_req).await
        } else {
            train_and_persist_reinforcement(&db, &r2, &challenge, &user_id, &train_req).await
        };
        match train_res {
            Ok(trained) => (trained.file, trained.model_config, trained.model_bytes),
            Err((_, detail)) => {
                emit_submit_step(
                    &state,
                    cid,
                    &user_id,
                    &job_id,
                    "prepare_model",
                    "error",
                    "Preparing and training model",
                    &detail,
                    vec![],
                );
                emit_ws(
                    &state,
                    cid,
                    &user_id,
                    ServerMessage::new(
                        "challenge.submit.failed",
                        json!({ "job_id": job_id, "detail": detail }),
                    ),
                );
                return;
            }
        }
    } else {
        let detail = format!("Unsupported challenge type '{}'", challenge.challenge_type);
        emit_submit_step(
            &state,
            cid,
            &user_id,
            &job_id,
            "prepare_model",
            "error",
            "Preparing model",
            &detail,
            vec![],
        );
        emit_ws(
            &state,
            cid,
            &user_id,
            ServerMessage::new(
                "challenge.submit.failed",
                json!({ "job_id": job_id, "detail": detail }),
            ),
        );
        return;
    };

    if let Some(obj) = sim_config.as_object_mut() {
        if let Some(gs) = &body.game_settings {
            obj.insert("gameSettings".into(), gs.clone());
        }
    }

    let mut prep_chips = vec![json!({ "label": model_file.display_name })];
    if let Some(acc) = model_file
        .config
        .get("metrics")
        .and_then(|m| m.get("accuracy"))
        .and_then(Value::as_f64)
    {
        prep_chips.push(json!({ "label": format!("Accuracy: {:.1}%", acc * 100.0) }));
    } else if let Some(ep) = model_file
        .config
        .get("metrics")
        .and_then(|m| m.get("episodes"))
        .and_then(Value::as_u64)
    {
        prep_chips.push(json!({ "label": format!("Episodes: {ep}") }));
        if let Some(best) = model_file
            .config
            .get("metrics")
            .and_then(|m| m.get("best_score"))
            .and_then(Value::as_u64)
        {
            prep_chips.push(json!({ "label": format!("Train Best: {best}") }));
        }
    }

    emit_submit_step(
        &state,
        cid,
        &user_id,
        &job_id,
        "prepare_model",
        "done",
        "Preparing and training model",
        &format!("Trained {}", model_file.display_name),
        prep_chips,
    );

    // Step 2: Run evaluation episodes with per-episode time limit and real-time progress updates
    let ws_state = state.clone();
    let ws_conn = connection_id.clone();
    let ws_user = user_id.clone();
    let ws_job = job_id.clone();
    let per_run_limit_secs = limits.gameplay_time_limit.as_secs();

    let sim_res = simulate_artifact_with_events(
        &challenge.game,
        sim_config,
        policy_bytes,
        SimulationLimits {
            time_limit: limits.gameplay_time_limit,
            episodes_limit: limits.play_count,
            per_episode_time_limit: true,
        },
        None,
        move |event| match event {
            SimulationEvent::EpisodeStarted { episode, total } => {
                emit_submit_step(
                    &ws_state,
                    ws_conn.as_deref(),
                    &ws_user,
                    &ws_job,
                    &format!("run_{episode}"),
                    "active",
                    &format!(
                        "Playing run {episode} of {total} (limit {per_run_limit_secs}s)"
                    ),
                    &format!("Run {episode}/{total}"),
                    vec![],
                );
            }
            SimulationEvent::EpisodeFinished {
                episode,
                total,
                score,
                timed_out,
                elapsed_ms,
            } => {
                let done_text = if timed_out {
                    format!(
                        "Run {episode}/{total} exceeded {per_run_limit_secs}s limit — Score: {score}"
                    )
                } else {
                    format!("Run {episode}/{total} finished — Score: {score}")
                };
                emit_submit_step(
                    &ws_state,
                    ws_conn.as_deref(),
                    &ws_user,
                    &ws_job,
                    &format!("run_{episode}"),
                    "done",
                    &format!("Playing run {episode} of {total}"),
                    &done_text,
                    vec![
                        json!({ "label": format!("Score: {score}") }),
                        json!({ "label": format!("{elapsed_ms}ms") }),
                        json!({ "label": if timed_out { "Time limit" } else { "Game over" } }),
                    ],
                );
            }
        },
    )
    .await;

    match sim_res {
        Ok(res) => {
            let count = res.scores.len().max(1) as f64;
            let sum: u64 = res.scores.iter().map(|&s| s as u64).sum();
            let avg_score = (sum as f64) / count;
            let best_score = res.scores.iter().copied().max().unwrap_or(0);
            let total_elapsed_ms = started_at.elapsed().as_millis() as u64;

            emit_ws(
                &state,
                cid,
                &user_id,
                ServerMessage::new(
                    "challenge.submit.completed",
                    json!({
                        "job_id": job_id,
                        "file": model_file,
                        "scores": res.scores,
                        "avg_score": avg_score,
                        "best_score": best_score,
                        "limiting": res.limiting,
                        "elapsed_ms": total_elapsed_ms,
                    }),
                ),
            );
        }
        Err(err) => {
            let detail = sim_err_msg(err);
            emit_ws(
                &state,
                cid,
                &user_id,
                ServerMessage::new(
                    "challenge.submit.failed",
                    json!({ "job_id": job_id, "detail": detail }),
                ),
            );
        }
    }
}
