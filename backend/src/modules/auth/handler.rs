use axum::{
    extract::State,
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::{DateTime, Utc};
use serde_json::json;
use tracing::error;

use crate::app::AppState;
use crate::middleware::auth::AuthUser;
use crate::utils::cookies::{build_clear_session_cookie, build_session_cookie};
use crate::utils::id::generate_guest_user_id;
use crate::utils::jwt::create_guest_token;

#[derive(sqlx::FromRow)]
struct UserRow {
    id: String,
    r#type: String,
    name: Option<String>,
    email: Option<String>,
    last_active: DateTime<Utc>,
}

pub async fn create_guest(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> impl IntoResponse {
    let db = match state.db() {
        Ok(db) => db,
        Err(msg) => {
            error!("error @module/auth/create_guest db config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                HeaderMap::new(),
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let now = Utc::now();
    let user_id = generate_guest_user_id();

    let res = sqlx::query_as::<_, UserRow>(
        "INSERT INTO users (id, type, name, email, password, created_at, last_active) \
         VALUES ($1, 'guest', NULL, NULL, NULL, $2, $2) \
         RETURNING id, type, name, email, last_active",
    )
    .bind(&user_id)
    .bind(now)
    .fetch_one(db)
    .await;

    let user = match res {
        Ok(u) => u,
        Err(err) => {
            error!("error @module/auth/create_guest: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                HeaderMap::new(),
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let token = create_guest_token(&state.config.jwt_secret, Some(&user.id));
    let mut out_headers = HeaderMap::new();
    out_headers.insert(header::SET_COOKIE, build_session_cookie(&headers, &token));

    (
        StatusCode::OK,
        out_headers,
        Json(json!({
            "user_id": user.id,
            "type": user.r#type,
            "name": user.name,
            "email": user.email,
            "last_active": user.last_active.to_rfc3339(),
            "token": token,
        })),
    )
}

pub async fn get_me(
    State(state): State<AppState>,
    auth: AuthUser,
    headers: HeaderMap,
) -> impl IntoResponse {
    let db = match state.db() {
        Ok(db) => db,
        Err(msg) => {
            error!("error @module/auth/get_me db config: {}", msg);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                HeaderMap::new(),
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let res = sqlx::query_as::<_, UserRow>(
        "UPDATE users SET last_active = $1 WHERE id = $2 \
         RETURNING id, type, name, email, last_active",
    )
    .bind(Utc::now())
    .bind(&auth.user_id)
    .fetch_optional(db)
    .await;

    let user = match res {
        Ok(Some(u)) => u,
        Ok(None) => {
            let mut out_headers = HeaderMap::new();
            out_headers.insert(header::SET_COOKIE, build_clear_session_cookie(&headers));
            return (
                StatusCode::UNAUTHORIZED,
                out_headers,
                Json(json!({ "detail": "Unauthenticated" })),
            );
        }
        Err(err) => {
            error!("error @module/auth/get_me: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                HeaderMap::new(),
                Json(json!({ "detail": "Internal server error" })),
            );
        }
    };

    let refreshed_token = create_guest_token(&state.config.jwt_secret, Some(&user.id));
    let mut out_headers = HeaderMap::new();
    out_headers.insert(
        header::SET_COOKIE,
        build_session_cookie(&headers, &refreshed_token),
    );

    (
        StatusCode::OK,
        out_headers,
        Json(json!({
            "id": user.id,
            "type": user.r#type,
            "name": user.name,
            "email": user.email,
            "last_active": user.last_active.to_rfc3339(),
            "token": refreshed_token,
        })),
    )
}

pub async fn logout(headers: HeaderMap) -> impl IntoResponse {
    let mut out_headers = HeaderMap::new();
    out_headers.insert(header::SET_COOKIE, build_clear_session_cookie(&headers));
    (
        StatusCode::OK,
        out_headers,
        Json(json!({ "detail": "Logout successful" })),
    )
}
