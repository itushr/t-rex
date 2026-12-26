use axum::{
    extract::State,
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::{DateTime, Utc};
use serde_json::{json, Value};
use tracing::error;

use crate::apis::models::onnx_export::export_dqn_onnx;
use crate::apis::models::save_rl_dto::{
    build_rl_config, build_saved_response, normalize_slug, resolve_display_name, SaveRlModelBody,
};
use crate::app::AppState;
use crate::middleware::auth::OptionalAuthUser;
use crate::utils::cookies::build_session_cookie;
use crate::utils::guest_session::resolve_or_create_guest_user;
use crate::utils::id::generate_file_id;
use crate::utils::storage_key::make_r2_key;

fn err_res(status: StatusCode, msg: &str) -> (StatusCode, HeaderMap, Json<Value>) {
    (status, HeaderMap::new(), Json(json!({ "detail": msg })))
}

/// Saves a reinforcement learning model artifact to R2 and records its config in `dashboard`.
pub async fn save_rl_model(
    State(state): State<AppState>,
    auth: OptionalAuthUser,
    headers: HeaderMap,
    Json(body): Json<SaveRlModelBody>,
) -> impl IntoResponse {
    let Some(game_id) = normalize_slug(body.game.as_deref().or(body.game_id.as_deref())) else {
        return err_res(StatusCode::BAD_REQUEST, "Valid game identifier is required");
    };
    let Some(model_id) = normalize_slug(body.model.as_deref().or(body.model_type.as_deref())) else {
        return err_res(StatusCode::BAD_REQUEST, "Valid model identifier is required");
    };
    if body.policy.is_null() {
        return err_res(StatusCode::BAD_REQUEST, "Model policy payload is required");
    }

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @apis/models/save_rl config: {}", msg);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let session = match resolve_or_create_guest_user(db, &state.config.jwt_secret, auth.user_id.as_deref()).await {
        Ok(s) => s,
        Err(err) => {
            error!("error @apis/models/save_rl session: {}", err);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let file_id = generate_file_id();
    let display_name = resolve_display_name(&body, &model_id, &game_id);
    let list = body.list.unwrap_or(true);
    let mut config = build_rl_config(&body, &model_id);

    let is_dqn = matches!(model_id.as_str(), "dqn" | "deep_q_network" | "deep-q-network");
    let (artifact_bytes, ext, content_type) = if is_dqn {
        let exported = match export_dqn_onnx(&body.policy) {
            Ok(e) => e,
            Err(err) => {
                return err_res(StatusCode::BAD_REQUEST, &format!("Invalid DQN policy: {err}"));
            }
        };
        if let Some(obj) = config.as_object_mut() {
            obj.insert("model".into(), json!("dqn"));
            obj.insert("modelType".into(), json!("dqn"));
            obj.insert("learningType".into(), json!("reinforcement"));
            obj.insert("format".into(), json!("onnx"));
            obj.insert("inputDim".into(), json!(exported.input_dim));
            obj.insert("layerShape".into(), json!(exported.layer_shape));
            obj.insert("classes".into(), json!(exported.actions));
            obj.entry("actions").or_insert_with(|| json!(exported.actions));
            obj.insert(
                "stateEncoder".into(),
                serde_json::to_value(&exported.state_encoder).unwrap_or(Value::Null),
            );
        }
        (exported.bytes, "onnx", "application/octet-stream")
    } else {
        let Ok(bytes) = serde_json::to_vec(&body.policy) else {
            return err_res(StatusCode::BAD_REQUEST, "Invalid policy payload");
        };
        (bytes, "json", "application/json")
    };

    let target_key = make_r2_key(&session.user_id, &game_id, "models", &format!("{file_id}.{ext}"));
    let r2_key = match r2.put_bytes(&target_key, artifact_bytes, content_type).await {
        Ok(k) => k,
        Err(err) => {
            error!("error @apis/models/save_rl r2 put: {}", err);
            return err_res(StatusCode::BAD_GATEWAY, "Failed to upload model to storage");
        }
    };

    let ts_res: Result<(DateTime<Utc>,), sqlx::Error> = sqlx::query_as(
        "INSERT INTO dashboard (id, user_id, display_name, list, game, type, config, key) \
         VALUES ($1, $2, $3, $4, $5, 'model', $6, $7) RETURNING timestamp",
    )
    .bind(&file_id).bind(&session.user_id).bind(&display_name).bind(list)
    .bind(&game_id).bind(&config).bind(&r2_key)
    .fetch_one(db).await;

    let timestamp = match ts_res {
        Ok((ts,)) => ts,
        Err(err) => {
            let _ = r2.delete_object(&r2_key).await;
            error!("error @apis/models/save_rl insert: {}", err);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Failed to save model record");
        }
    };

    let mut out_headers = HeaderMap::new();
    if let Some(ref tok) = session.token {
        out_headers.insert(header::SET_COOKIE, build_session_cookie(&headers, tok));
    }
    let payload = build_saved_response(
        &file_id, &session.user_id, &display_name, list, &game_id, config, &r2_key, timestamp, session.token,
    );
    (StatusCode::CREATED, out_headers, Json(payload))
}
