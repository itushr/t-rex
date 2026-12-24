pub mod game_registry;
pub mod model_registry;
pub mod sandbox;

use std::time::Duration;

use axum::http::StatusCode;
use serde::Serialize;
use tracing::error;

use crate::app::AppState;
use crate::db::dashboard::DashboardItem;

use self::game_registry::normalize_game_id;
use self::model_registry::MAX_POLICY_BYTES;
use self::sandbox::{IsolatedSimInput, run_isolated_simulation};

const R2_FETCH_TIMEOUT: Duration = Duration::from_secs(20);

#[derive(Debug, Clone, Copy)]
pub struct SimulationLimits {
    pub time_limit: Duration,
    pub episodes_limit: usize,
}

#[derive(Debug, Clone)]
pub struct SimulationRequest {
    pub user_id: String,
    pub model_id: String,
    pub game_id: Option<String>,
    pub limits: SimulationLimits,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum LimitingReason {
    Time,
    Episode,
}

#[derive(Debug, Clone, Serialize)]
pub struct SimulationResult {
    pub limiting: LimitingReason,
    pub scores: Vec<u32>,
}

#[derive(Debug)]
pub enum SimulationError {
    BadRequest(String),
    NotFound(String),
    Unsupported(String),
    Storage(String),
    Internal(String),
}

impl SimulationError {
    pub fn into_http(self) -> (StatusCode, String) {
        match self {
            Self::BadRequest(msg) | Self::Unsupported(msg) => (StatusCode::BAD_REQUEST, msg),
            Self::NotFound(msg) => (StatusCode::NOT_FOUND, msg),
            Self::Storage(msg) => (StatusCode::BAD_GATEWAY, msg),
            Self::Internal(msg) => (StatusCode::INTERNAL_SERVER_ERROR, msg),
        }
    }
}

/// Fetches the saved model config & R2 policy artifact, then executes an isolated headless
/// RL gameplay simulation bounded by `limits` (wall-clock simulation time and episode count).
pub async fn simulate(
    state: &AppState,
    req: SimulationRequest,
) -> Result<SimulationResult, SimulationError> {
    let model_id = req.model_id.trim();
    if model_id.is_empty() || model_id.len() > 64 {
        return Err(SimulationError::BadRequest(
            "Valid model_id is required".into(),
        ));
    }
    if req.limits.episodes_limit == 0 {
        return Err(SimulationError::BadRequest(
            "episodes_limit must be at least 1".into(),
        ));
    }
    if req.limits.time_limit.is_zero() {
        return Err(SimulationError::BadRequest(
            "time_limit must be greater than zero".into(),
        ));
    }

    let (db, r2) = match (state.db(), state.r2()) {
        (Ok(db), Ok(r2)) => (db, r2),
        (Err(msg), _) | (_, Err(msg)) => {
            error!("error @modules/simulation/reinforcement config: {}", msg);
            return Err(SimulationError::Internal("Internal server error".into()));
        }
    };

    let row = sqlx::query_as::<_, DashboardItem>(
        "SELECT id, user_id, display_name, list, game, type, config, key, timestamp \
         FROM dashboard \
         WHERE id = $1 AND user_id = $2 AND type = 'model' \
         LIMIT 1",
    )
    .bind(model_id)
    .bind(&req.user_id)
    .fetch_optional(db)
    .await
    .map_err(|err| {
        error!("error @modules/simulation/reinforcement db query: {}", err);
        SimulationError::Internal("Internal server error".into())
    })?;

    let Some(item) = row else {
        return Err(SimulationError::NotFound("Model not found".into()));
    };

    let resolved_game = normalize_game_id(&item.game).ok_or_else(|| {
        SimulationError::Unsupported(format!("Unsupported game '{}'", item.game))
    })?;

    if let Some(requested_game) = req
        .game_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let normalized_req = normalize_game_id(requested_game).ok_or_else(|| {
            SimulationError::Unsupported(format!("Unsupported game '{requested_game}'"))
        })?;
        if normalized_req != resolved_game {
            return Err(SimulationError::BadRequest(
                "Model does not belong to the requested game".into(),
            ));
        }
    }

    let policy_bytes = tokio::time::timeout(R2_FETCH_TIMEOUT, r2.get_bytes(&item.key))
        .await
        .map_err(|_| SimulationError::Storage("Timed out fetching model artifact".into()))?
        .map_err(|err| {
            error!("error @modules/simulation/reinforcement r2 fetch: {}", err);
            SimulationError::Storage("Failed to fetch model artifact from storage".into())
        })?;

    if policy_bytes.len() > MAX_POLICY_BYTES {
        return Err(SimulationError::BadRequest(
            "Model artifact exceeds maximum allowed size".into(),
        ));
    }

    run_isolated_simulation(IsolatedSimInput {
        game_id: resolved_game.to_string(),
        config: item.config,
        policy_bytes,
        limits: req.limits,
        seed: None,
    })
    .await
}
