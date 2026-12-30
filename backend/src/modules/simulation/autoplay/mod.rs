pub mod game_registry;
pub mod model_registry;
pub mod sandbox;

use std::time::Duration;

use serde::Serialize;
use serde_json::Value;

use self::game_registry::normalize_game_id;
use self::model_registry::MAX_POLICY_BYTES;
use self::sandbox::{
    IsolatedSimInput, run_isolated_simulation, run_isolated_simulation_with_events,
};

#[derive(Debug, Clone, Copy)]
pub struct SimulationLimits {
    pub time_limit: Duration,
    pub episodes_limit: usize,
    pub per_episode_time_limit: bool,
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

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SimulationEvent {
    EpisodeStarted {
        episode: usize,
        total: usize,
    },
    EpisodeFinished {
        episode: usize,
        total: usize,
        score: u32,
        timed_out: bool,
        elapsed_ms: u64,
    },
}

#[derive(Debug)]
pub enum SimulationError {
    BadRequest(String),
    Unsupported(String),
    Internal(String),
}

/// Executes an isolated headless gameplay simulation for a resolved game and policy artifact bytes,
/// bounded by `limits`. Pure domain module: no DB/HTTP coupling.
pub async fn simulate_artifact(
    game_id: &str,
    config: Value,
    policy_bytes: Vec<u8>,
    limits: SimulationLimits,
    seed: Option<u64>,
) -> Result<SimulationResult, SimulationError> {
    if limits.episodes_limit == 0 {
        return Err(SimulationError::BadRequest(
            "episodes_limit must be at least 1".into(),
        ));
    }
    if limits.time_limit.is_zero() {
        return Err(SimulationError::BadRequest(
            "time_limit must be greater than zero".into(),
        ));
    }

    let resolved_game = normalize_game_id(game_id).ok_or_else(|| {
        SimulationError::Unsupported(format!("Unsupported game '{game_id}'"))
    })?;

    if policy_bytes.len() > MAX_POLICY_BYTES {
        return Err(SimulationError::BadRequest(
            "Model artifact exceeds maximum allowed size".into(),
        ));
    }

    run_isolated_simulation(IsolatedSimInput {
        game_id: resolved_game.to_string(),
        config,
        policy_bytes,
        limits,
        seed,
    })
    .await
}

/// Executes an isolated headless gameplay simulation while emitting per-episode start/finish events.
pub async fn simulate_artifact_with_events<F>(
    game_id: &str,
    config: Value,
    policy_bytes: Vec<u8>,
    limits: SimulationLimits,
    seed: Option<u64>,
    on_event: F,
) -> Result<SimulationResult, SimulationError>
where
    F: FnMut(SimulationEvent) + Send + 'static,
{
    if limits.episodes_limit == 0 {
        return Err(SimulationError::BadRequest(
            "episodes_limit must be at least 1".into(),
        ));
    }
    if limits.time_limit.is_zero() {
        return Err(SimulationError::BadRequest(
            "time_limit must be greater than zero".into(),
        ));
    }

    let resolved_game = normalize_game_id(game_id).ok_or_else(|| {
        SimulationError::Unsupported(format!("Unsupported game '{game_id}'"))
    })?;

    if policy_bytes.len() > MAX_POLICY_BYTES {
        return Err(SimulationError::BadRequest(
            "Model artifact exceeds maximum allowed size".into(),
        ));
    }

    run_isolated_simulation_with_events(
        IsolatedSimInput {
            game_id: resolved_game.to_string(),
            config,
            policy_bytes,
            limits,
            seed,
        },
        Box::new(on_event),
    )
    .await
}
