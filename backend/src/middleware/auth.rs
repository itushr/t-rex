use axum::{
    extract::FromRequestParts,
    http::{request::Parts, StatusCode},
    Json,
};
use serde_json::{json, Value};

use crate::app::AppState;
use crate::utils::cookies::extract_auth_token;
use crate::utils::jwt::decode_guest_token;

/// Extractor requiring a valid guest/user JWT via cookie, Bearer header, or `?token=`.
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: String,
}

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = (StatusCode, Json<Value>);

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let raw = extract_auth_token(&parts.headers, &parts.uri).ok_or_else(|| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "detail": "Authentication session required" })),
            )
        })?;

        let user_id = decode_guest_token(&state.config.jwt_secret, &raw).map_err(|detail| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "detail": detail })),
            )
        })?;

        Ok(AuthUser { user_id })
    }
}

/// Extractor resolving an optional authenticated user without failing unauthenticated requests.
#[derive(Debug, Clone)]
pub struct OptionalAuthUser {
    pub user_id: Option<String>,
}

impl FromRequestParts<AppState> for OptionalAuthUser {
    type Rejection = std::convert::Infallible;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let user_id = extract_auth_token(&parts.headers, &parts.uri)
            .and_then(|raw| decode_guest_token(&state.config.jwt_secret, &raw).ok());
        Ok(OptionalAuthUser { user_id })
    }
}
