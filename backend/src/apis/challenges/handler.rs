use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde_json::{json, Value};
use tracing::error;

use crate::apis::challenges::dto::CreateChallengeRequest;
use crate::app::AppState;
use crate::db::challenge::{
    find_public_by_identifier, insert_challenge, list_public_challenges, NewChallengeParams,
};
use crate::utils::id::generate_challenge_id;

/// `POST /api/challenges` — creates a new challenge keeping R2 dataset keys empty.
pub async fn create_challenge(
    State(state): State<AppState>,
    Json(body): Json<CreateChallengeRequest>,
) -> (StatusCode, Json<Value>) {
    let validated = match body.validate() {
        Ok(v) => v,
        Err(detail) => {
            return (StatusCode::BAD_REQUEST, Json(json!({ "detail": detail })));
        }
    };

    let db = match state.db() {
        Ok(db) => db,
        Err(msg) => {
            error!("error @apis/challenges/create_challenge db config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let id = generate_challenge_id();
    let params = NewChallengeParams {
        id,
        frontend_id: validated.frontend_id,
        slug: validated.slug,
        title: validated.title,
        game: validated.game,
        difficulty: validated.difficulty,
        challenge_type: validated.challenge_type,
        problem: validated.problem,
        acceptance_ratio: validated.acceptance_ratio,
        like_count: validated.like_count,
        dislike_count: validated.dislike_count,
        play_count: validated.play_count,
        gameplay_time_limit: validated.gameplay_time_limit,
        training_time_limit: validated.training_time_limit,
        models: validated.models,
        solution_template: validated.solution_template,
        variables: validated.variables,
        test_datasets: validated.test_datasets,
    };

    match insert_challenge(db, params).await {
        Ok(created) => (
            StatusCode::CREATED,
            Json(json!({ "challenge_data": created })),
        ),
        Err(sqlx::Error::Database(db_err)) if db_err.code().as_deref() == Some("23505") => (
            StatusCode::CONFLICT,
            Json(json!({ "detail": "A challenge with this slug or frontendId already exists" })),
        ),
        Err(err) => {
            error!("error @apis/challenges/create_challenge insert: {}", err);
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            )
        }
    }
}

/// `GET /api/challenges/{id}` — fetches public challenge data (hides `datasets`, returns sanitized `test_datasets`).
pub async fn get_challenge(
    State(state): State<AppState>,
    Path(identifier): Path<String>,
) -> (StatusCode, Json<Value>) {
    let clean = identifier.trim();
    if clean.is_empty() || clean.len() > 128 {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "Valid challenge id or slug is required" })),
        );
    }

    let db = match state.db() {
        Ok(db) => db,
        Err(msg) => {
            error!("error @apis/challenges/get_challenge db config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    match find_public_by_identifier(db, clean).await {
        Ok(Some(challenge)) => (
            StatusCode::OK,
            Json(json!({ "challenge_data": challenge })),
        ),
        Ok(None) => (
            StatusCode::NOT_FOUND,
            Json(json!({ "detail": "Challenge not found" })),
        ),
        Err(err) => {
            error!("error @apis/challenges/get_challenge query: {}", err);
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            )
        }
    }
}

/// `GET /api/challenges` — lists public challenge summaries (without `dataset_keys`).
pub async fn list_challenges(State(state): State<AppState>) -> (StatusCode, Json<Value>) {
    let db = match state.db() {
        Ok(db) => db,
        Err(msg) => {
            error!("error @apis/challenges/list_challenges db config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    match list_public_challenges(db).await {
        Ok(challenges) => (StatusCode::OK, Json(json!({ "challenges": challenges }))),
        Err(err) => {
            error!("error @apis/challenges/list_challenges query: {}", err);
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({ "detail": "Internal server error" })),
            )
        }
    }
}
