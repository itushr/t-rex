use axum::{
    extract::{Path, Query, State},
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::Utc;
use immitation_shared::{Dataset, FeatureValue};
use serde::Deserialize;
use serde_json::{json, Value};
use tracing::error;

use crate::app::AppState;
use crate::db::challenge::find_internal_by_identifier;
use crate::db::challenge_file::{
    delete_challenge_file, find_challenge_file_internal, insert_challenge_file,
    list_challenge_files, ChallengeFilePublic, NewChallengeFileParams,
};
use crate::middleware::auth::{AuthUser, OptionalAuthUser};
use crate::utils::cookies::build_session_cookie;
use crate::utils::guest_session::resolve_or_create_guest_user;
use crate::utils::id::generate_file_id;
use crate::utils::storage_key::make_r2_key;

const SIGNED_URL_TTL_SECONDS: u64 = 300;

#[derive(Debug, Deserialize)]
pub struct ListChallengeFilesQuery {
    pub r#type: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateChallengeDatasetBody {
    pub display_name: Option<String>,
    pub features: Option<Vec<String>>,
    pub feature_specs: Option<Value>,
    pub variables: Option<Value>,
    pub actions: Option<Vec<String>>,
    pub game_settings: Option<Value>,
    pub samples: Option<Value>,
    pub csv: Option<String>,
}

fn escape_csv_field(raw: &str) -> String {
    if raw.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", raw.replace('"', "\"\""))
    } else {
        raw.to_string()
    }
}

fn feature_value_to_csv(v: Option<&FeatureValue>) -> String {
    match v {
        Some(FeatureValue::Bool(b)) => b.to_string(),
        Some(FeatureValue::Number(n)) if n.is_finite() => n.to_string(),
        Some(FeatureValue::Text(s)) => escape_csv_field(s),
        _ => "0".to_string(),
    }
}

pub fn serialize_dataset_csv(dataset: &Dataset) -> Vec<u8> {
    let mut out = String::with_capacity(dataset.samples.len().saturating_mul(64));
    for (idx, feat) in dataset.features.iter().enumerate() {
        if idx > 0 {
            out.push(',');
        }
        out.push_str(&escape_csv_field(feat));
    }
    out.push_str(",action\n");

    for sample in &dataset.samples {
        for (idx, feat) in dataset.features.iter().enumerate() {
            if idx > 0 {
                out.push(',');
            }
            out.push_str(&feature_value_to_csv(sample.features.get(feat)));
        }
        out.push(',');
        out.push_str(&escape_csv_field(&sample.action));
        out.push('\n');
    }
    out.into_bytes()
}

/// `GET /api/challenges/{id}/files?type=dataset|model`
/// Lists the authenticated user's files (datasets/models) for a specific challenge.
pub async fn list_files(
    State(state): State<AppState>,
    auth: OptionalAuthUser,
    Path(identifier): Path<String>,
    Query(query): Query<ListChallengeFilesQuery>,
) -> (StatusCode, Json<Value>) {
    let clean_id = identifier.trim();
    if clean_id.is_empty() || clean_id.len() > 128 {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "Valid challenge id or slug is required" })),
        );
    }

    let file_type = match query.r#type.as_deref().map(str::trim) {
        Some("") | None => None,
        Some("dataset") => Some("dataset"),
        Some("model") => Some("model"),
        Some(_) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({ "detail": "type must be 'dataset' or 'model'" })),
            );
        }
    };

    let Some(user_id) = auth.user_id else {
        return (StatusCode::OK, Json(json!({ "files": [] })));
    };

    let db = match state.db() {
        Ok(db) => db,
        Err(msg) => {
            error!("error @apis/challenges/files/list_files db config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let challenge = match find_internal_by_identifier(db, clean_id).await {
        Ok(Some(c)) => c,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(json!({ "detail": "Challenge not found" })),
            );
        }
        Err(err) => {
            error!("error @apis/challenges/files/list_files challenge lookup: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    match list_challenge_files(db, &challenge.id, &user_id, file_type).await {
        Ok(files) => (StatusCode::OK, Json(json!({ "files": files }))),
        Err(err) => {
            error!("error @apis/challenges/files/list_files query: {}", err);
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            )
        }
    }
}

/// `POST /api/challenges/{id}/datasets`
/// Saves a recorded gameplay dataset for this challenge + user to R2 and `challenge_files`.
pub async fn save_dataset(
    State(state): State<AppState>,
    auth: OptionalAuthUser,
    headers: HeaderMap,
    Path(identifier): Path<String>,
    Json(body): Json<CreateChallengeDatasetBody>,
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
            error!("error @apis/challenges/files/save_dataset config: {}", msg);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let challenge = match find_internal_by_identifier(db, clean_id).await {
        Ok(Some(c)) => c,
        Ok(None) => return err_res(StatusCode::NOT_FOUND, "Challenge not found"),
        Err(err) => {
            error!("error @apis/challenges/files/save_dataset challenge query: {}", err);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let mut dataset = if let Some(ref csv_raw) = body.csv {
        match Dataset::from_csv(csv_raw, None, body.features.as_deref()) {
            Ok(ds) => ds,
            Err(e) => return err_res(StatusCode::BAD_REQUEST, &e),
        }
    } else if let Some(ref samples_val) = body.samples {
        match Dataset::from_json_value(samples_val) {
            Ok(mut parsed) => {
                if let Some(ref requested) = body.features {
                    let filtered: Vec<String> = requested
                        .iter()
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty())
                        .collect();
                    if !filtered.is_empty() {
                        // Keep all captured observation/feature columns if present so re-featurizing works later
                        let mut union = parsed.features.clone();
                        for f in filtered {
                            if !union.contains(&f) {
                                union.push(f);
                            }
                        }
                        parsed.features = union;
                    }
                }
                parsed
            }
            Err(e) => return err_res(StatusCode::BAD_REQUEST, &e),
        }
    } else {
        return err_res(StatusCode::BAD_REQUEST, "Gameplay samples or CSV dataset is required");
    };

    if let Some(ref allowed_actions) = body.actions {
        if !allowed_actions.is_empty() {
            dataset
                .samples
                .retain(|s| allowed_actions.iter().any(|a| a == &s.action));
        }
    }

    if dataset.samples.is_empty() {
        return err_res(StatusCode::BAD_REQUEST, "No gameplay samples recorded yet");
    }
    if dataset.features.is_empty() {
        return err_res(StatusCode::BAD_REQUEST, "Recorded dataset contains no features");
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
            error!("error @apis/challenges/files/save_dataset session: {}", err);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error");
        }
    };

    let mut distinct_actions: Vec<String> = Vec::new();
    for s in &dataset.samples {
        if !distinct_actions.iter().any(|a| a == &s.action) {
            distinct_actions.push(s.action.clone());
        }
    }
    distinct_actions.sort();

    let dataset_id = generate_file_id();
    let csv_bytes = serialize_dataset_csv(&dataset);
    let rows_count = dataset.samples.len();
    let cols_count = dataset.features.len() + 1;

    let category = format!("challenges/{}/datasets", challenge.id);
    let target_key = make_r2_key(&session.user_id, &challenge.game, &category, &format!("{dataset_id}.csv"));

    let r2_key = match r2.put_bytes(&target_key, csv_bytes, "text/csv").await {
        Ok(k) => k,
        Err(err) => {
            error!("error @apis/challenges/files/save_dataset r2 put: {}", err);
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Failed to save dataset to storage");
        }
    };

    let now_ts = Utc::now().timestamp();
    let display_name = body
        .display_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(128).collect::<String>())
        .unwrap_or_else(|| format!("Recording {now_ts}"));

    let config = json!({
        "rows": rows_count,
        "columns": cols_count,
        "features": dataset.features,
        "featureSpecs": body.feature_specs,
        "variables": body.variables,
        "actions": distinct_actions,
        "gameSettings": body.game_settings,
    });

    let inserted = match insert_challenge_file(
        db,
        NewChallengeFileParams {
            id: dataset_id,
            challenge_id: challenge.id,
            user_id: session.user_id.clone(),
            display_name,
            game: challenge.game,
            file_type: "dataset".to_string(),
            config,
            key: r2_key.clone(),
        },
    )
    .await
    {
        Ok(f) => f,
        Err(err) => {
            error!("error @apis/challenges/files/save_dataset db insert: {}", err);
            let _ = r2.delete_object(&r2_key).await;
            return err_res(StatusCode::INTERNAL_SERVER_ERROR, "Failed to save dataset record");
        }
    };

    let mut out_headers = HeaderMap::new();
    if let Some(ref tok) = session.token {
        out_headers.insert(header::SET_COOKIE, build_session_cookie(&headers, tok));
    }

    let mut payload = json!({
        "file": inserted,
        "user_id": session.user_id,
    });
    if let (Some(tok), Some(obj)) = (session.token, payload.as_object_mut()) {
        obj.insert("token".into(), Value::String(tok));
    }

    (StatusCode::CREATED, out_headers, Json(payload))
}

/// `GET /api/challenges/{id}/files/{file_id}`
/// Returns metadata and a short-lived presigned download URL for a user's challenge file (without exposing R2 key).
pub async fn get_file(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((identifier, file_id)): Path<(String, String)>,
) -> (StatusCode, Json<Value>) {
    let clean_cid = identifier.trim();
    let clean_fid = file_id.trim();
    if clean_cid.is_empty() || clean_fid.is_empty() || clean_fid.len() > 64 {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "Valid challenge id and file id are required" })),
        );
    }

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @apis/challenges/files/get_file config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let challenge = match find_internal_by_identifier(db, clean_cid).await {
        Ok(Some(c)) => c,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(json!({ "detail": "Challenge not found" })),
            );
        }
        Err(err) => {
            error!("error @apis/challenges/files/get_file challenge lookup: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let row = match find_challenge_file_internal(db, &challenge.id, clean_fid, &auth.user_id).await {
        Ok(Some(r)) => r,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(json!({ "detail": "Challenge file not found" })),
            );
        }
        Err(err) => {
            error!("error @apis/challenges/files/get_file query: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let signed_url = r2.create_presigned_get_url(&row.key, SIGNED_URL_TTL_SECONDS);
    let public_file: ChallengeFilePublic = row.into();

    (
        StatusCode::OK,
        Json(json!({
            "file": public_file,
            "url": signed_url,
            "expires_in": SIGNED_URL_TTL_SECONDS,
        })),
    )
}

/// `DELETE /api/challenges/{id}/files/{file_id}`
/// Deletes a user's challenge file from DB and R2.
pub async fn remove_file(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((identifier, file_id)): Path<(String, String)>,
) -> (StatusCode, Json<Value>) {
    let clean_cid = identifier.trim();
    let clean_fid = file_id.trim();
    if clean_cid.is_empty() || clean_fid.is_empty() || clean_fid.len() > 64 {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "Valid challenge id and file id are required" })),
        );
    }

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @apis/challenges/files/remove_file config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let challenge = match find_internal_by_identifier(db, clean_cid).await {
        Ok(Some(c)) => c,
        Ok(None) => {
            return (
                StatusCode::NOT_FOUND,
                Json(json!({ "detail": "Challenge not found" })),
            );
        }
        Err(err) => {
            error!("error @apis/challenges/files/remove_file challenge lookup: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    match delete_challenge_file(db, &challenge.id, clean_fid, &auth.user_id).await {
        Ok(Some(deleted)) => {
            if let Err(err) = r2.delete_object(&deleted.key).await {
                error!(
                    "error @apis/challenges/files/remove_file r2 delete '{}': {}",
                    deleted.key, err
                );
            }
            (StatusCode::OK, Json(json!({ "ok": true, "id": deleted.id })))
        }
        Ok(None) => (
            StatusCode::NOT_FOUND,
            Json(json!({ "detail": "Challenge file not found" })),
        ),
        Err(err) => {
            error!("error @apis/challenges/files/remove_file delete query: {}", err);
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            )
        }
    }
}
