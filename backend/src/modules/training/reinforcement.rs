use std::time::{Duration, Instant};

use dqn::{DqnAgent, DqnConfig, DqnStateEncoder};
use game_shared::reward::RewardTracker;
use game_shared::status::GameStatus;
use q_learning::{QConfig, QLearningAgent};
use rl_shared::{ParamValue, RlAgent, Transition};
use serde_json::{json, Value};

use crate::modules::export::onnx::export_dqn_onnx;
use crate::modules::simulation::autoplay::game_registry::{
    build_headless_game, resolve_blueprint, GameBlueprint,
};
use crate::modules::simulation::autoplay::sandbox::{
    advance_tick_1x, build_derived_context, extract_score, filter_valid_actions, resolve_actions,
};

const MAX_TRAINING_TIME_SECS: u64 = 120;
const DEFAULT_MAX_EPISODES: usize = 400;
const MAX_EPISODE_STEPS: usize = 25_000;
const EVENT_DRAIN_STRIDE: usize = 16;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RlAlgo {
    QLearning,
    Dqn,
}

impl RlAlgo {
    pub fn parse(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "q-learning" | "q_learning" | "qlearning" | "q-table" | "q_table" => {
                Some(Self::QLearning)
            }
            "dqn" | "deep_q_network" | "deep-q-network" => Some(Self::Dqn),
            _ => None,
        }
    }

    pub fn canonical_name(self) -> &'static str {
        match self {
            Self::QLearning => "q-learning",
            Self::Dqn => "dqn",
        }
    }

    pub fn save_model_type(self) -> &'static str {
        match self {
            Self::QLearning => "q_learning",
            Self::Dqn => "dqn",
        }
    }

    pub fn state_type(self) -> &'static str {
        match self {
            Self::QLearning => "discrete",
            Self::Dqn => "numeric",
        }
    }

    pub fn artifact_format(self) -> &'static str {
        match self {
            Self::QLearning => "json",
            Self::Dqn => "onnx",
        }
    }
}

#[derive(Debug, Clone)]
pub struct RlTrainInput {
    pub game_id: String,
    pub algo: RlAlgo,
    pub actions: Vec<String>,
    pub params: Value,
    pub allowed_variables: Option<Vec<String>>,
    pub states: Option<Value>,
    pub rewards: Option<Value>,
    pub game_settings: Option<Value>,
    pub training_time_limit: Duration,
    pub tick_ms: Option<f64>,
    pub seed: Option<u64>,
}

#[derive(Debug, Clone)]
pub struct RlTrainOutput {
    pub artifact_bytes: Vec<u8>,
    pub format: &'static str,
    pub actions: Vec<String>,
    pub resolved_states: Value,
    pub resolved_rewards: Value,
    pub resolved_game_settings: Value,
    pub tick_ms: f64,
    pub episodes: usize,
    pub total_steps: usize,
    pub best_score: u32,
    pub avg_score: f64,
    pub last_scores: Vec<u32>,
    pub state_encoder: Option<DqnStateEncoder>,
    pub input_dim: Option<usize>,
    pub layer_shape: Option<Vec<usize>>,
    pub elapsed_ms: u64,
}

fn build_rl_config_json(
    input: &RlTrainInput,
    blueprint: &GameBlueprint,
) -> (Value, f64) {
    let tick_ms = input
        .tick_ms
        .filter(|v| v.is_finite() && *v > 0.0)
        .unwrap_or(blueprint.default_tick_ms);
    let mut obj = serde_json::Map::new();
    obj.insert("model".into(), Value::String(input.algo.canonical_name().into()));
    obj.insert(
        "modelType".into(),
        Value::String(input.algo.save_model_type().into()),
    );
    obj.insert("stateType".into(), Value::String(input.algo.state_type().into()));
    if !input.actions.is_empty() {
        obj.insert("actions".into(), json!(input.actions));
    }
    if let Some(ref states) = input.states {
        let non_empty = match states {
            Value::Array(a) => !a.is_empty(),
            Value::Object(m) => !m.is_empty(),
            _ => !states.is_null(),
        };
        if non_empty {
            obj.insert("states".into(), states.clone());
        }
    }
    if let Some(ref gs) = input.game_settings {
        if gs.is_object() {
            obj.insert("gameSettings".into(), gs.clone());
        }
    }
    obj.insert("rl".into(), json!({ "tickMs": tick_ms }));
    (Value::Object(obj), tick_ms)
}

fn build_reward_tracker(
    raw_rewards: Option<&Value>,
    allowed: Option<&std::collections::HashSet<String>>,
) -> Result<(RewardTracker, Value), String> {
    let mut tracker = RewardTracker::default();
    let effective = match raw_rewards {
        Some(Value::Array(arr)) if !arr.is_empty() => Value::Array(arr.clone()),
        Some(Value::Object(map)) if !map.is_empty() => Value::Object(map.clone()),
        _ => json!([
            { "event": "game_over", "points": -10.0, "enabled": true },
            { "when": "true", "points": 0.1, "enabled": true }
        ]),
    };
    let json_str = serde_json::to_string(&effective)
        .map_err(|e| format!("Failed to serialize reward rules: {e}"))?;
    tracker.set_policy_json_validated(&json_str, allowed)?;
    Ok((tracker, effective))
}

fn json_to_param_value(val: &Value) -> Option<ParamValue> {
    match val {
        Value::Bool(b) => Some(ParamValue::Bool(*b)),
        Value::Number(n) => n.as_f64().filter(|v| v.is_finite()).map(ParamValue::Number),
        Value::String(s) => s
            .trim()
            .parse::<f64>()
            .ok()
            .filter(|v| v.is_finite())
            .map(ParamValue::Number),
        Value::Array(arr) => {
            let list: Vec<String> = arr
                .iter()
                .filter_map(Value::as_str)
                .map(String::from)
                .collect();
            Some(ParamValue::StringList(list))
        }
        _ => None,
    }
}

fn apply_rl_params(agent: &mut dyn RlAgent, params: &Value) {
    let Some(map) = params.as_object() else {
        return;
    };
    for (k, v) in map {
        if matches!(
            k.as_str(),
            "model" | "modelType" | "episodes" | "maxEpisodes" | "max_episodes"
        ) {
            continue;
        }
        if let Some(pv) = json_to_param_value(v) {
            let _ = agent.set_param(k, pv);
        }
    }
}

fn resolve_episode_cap(params: &Value) -> usize {
    let raw = params
        .as_object()
        .and_then(|m| {
            m.get("maxEpisodes")
                .or_else(|| m.get("max_episodes"))
                .or_else(|| m.get("episodes"))
        })
        .and_then(|v| {
            v.as_u64()
                .or_else(|| v.as_f64().map(|n| n.max(1.0) as u64))
        });
    raw.map(|n| (n as usize).clamp(1, 5000))
        .unwrap_or(DEFAULT_MAX_EPISODES)
}

/// Trains Q-Learning or DQN headlessly inside an isolated synchronous loop bounded
/// by `input.training_time_limit`, returning exported artifact bytes and metrics.
pub fn fit_rl_model(input: RlTrainInput) -> Result<RlTrainOutput, String> {
    let blueprint = resolve_blueprint(&input.game_id)
        .ok_or_else(|| format!("Unsupported challenge game '{}'", input.game_id))?;
    let (sim_config, tick_ms) = build_rl_config_json(&input, blueprint);
    let actions = resolve_actions(&sim_config, blueprint)?;

    let mut derived = build_derived_context(&sim_config, blueprint)?;
    if let Some(ref vars) = input.allowed_variables {
        if !vars.is_empty() {
            derived.set_allowed_observations(Some(vars.clone()));
            let mut scope: std::collections::HashSet<String> = vars.iter().cloned().collect();
            for k in derived.variables.keys() {
                scope.insert(k.to_string());
            }
            for k in derived.features.keys() {
                scope.insert(k.to_string());
            }
            derived.state.validate_vars(&scope, "state")?;
        }
    }

    let allowed_reward_vars = derived.reward_allowed_vars();
    let (mut rewards, resolved_rewards) =
        build_reward_tracker(input.rewards.as_ref(), allowed_reward_vars.as_ref())?;

    let mut agent: Box<dyn RlAgent> = match input.algo {
        RlAlgo::QLearning => {
            let mut cfg = QConfig::default();
            cfg.actions = actions.clone();
            cfg.seed = input.seed.or(Some(42));
            Box::new(QLearningAgent::new(cfg))
        }
        RlAlgo::Dqn => {
            let mut cfg = DqnConfig::default();
            cfg.actions = actions.clone();
            cfg.seed = input.seed.or(Some(42));
            Box::new(DqnAgent::new(cfg))
        }
    };
    apply_rl_params(agent.as_mut(), &input.params);

    let time_limit = input
        .training_time_limit
        .clamp(Duration::from_millis(250), Duration::from_secs(MAX_TRAINING_TIME_SECS));
    let max_episodes = resolve_episode_cap(&input.params);

    let mut game = build_headless_game(blueprint, &sim_config, input.seed)?;
    let tick_secs = (tick_ms / 1000.0).max(0.001);
    let started_at = Instant::now();

    let mut scores: Vec<u32> = Vec::new();
    let mut best_score: u32 = 0;
    let mut total_steps: usize = 0;

    for ep in 0..max_episodes {
        if ep > 0 && started_at.elapsed() >= time_limit {
            break;
        }

        rewards.reset();
        game.restart();
        game.start();
        let _ = game.drain_events();

        let mut prev: Option<(String, String)> = None;
        let mut ep_steps: usize = 0;

        while game.status() == GameStatus::Playing && ep_steps < MAX_EPISODE_STEPS {
            if ep_steps % 64 == 0 && started_at.elapsed() >= time_limit {
                break;
            }

            let obs = game.observations();
            let curr_state = derived.eval_state_key(&obs);
            let valid_actions = filter_valid_actions(game.as_ref(), &actions);

            if let Some((prev_state, prev_action)) = prev.take() {
                let reward = rewards.consume();
                agent.record_step(Transition {
                    state: prev_state,
                    action: prev_action,
                    reward,
                    next_state: curr_state.clone(),
                    next_valid_actions: valid_actions.clone(),
                    done: false,
                });
            }

            let chosen = agent.select_action(&curr_state, &valid_actions);
            let _ = game.dispatch_control(&chosen, true);
            prev = Some((curr_state, chosen));

            let was_playing = game.status() == GameStatus::Playing;
            advance_tick_1x(game.as_mut(), tick_secs);

            let events = game.drain_events();
            if events
                .iter()
                .any(|e| e.name == "started" || e.name == "restarted")
            {
                rewards.reset();
            }
            if !rewards.policy.is_empty() && !events.is_empty() {
                let ev_env = derived.build_env(&game.observations());
                let pts = rewards.policy.eval_events(&events, &ev_env);
                rewards.add(pts);
            }
            if was_playing && !rewards.policy.is_empty() {
                let step_env = derived.build_env(&game.observations());
                let cond_pts = rewards.policy.eval_conditions(&step_env);
                rewards.add(cond_pts);
            }
            if was_playing {
                rewards.finish_step();
            }

            if total_steps % EVENT_DRAIN_STRIDE == 0 {
                let _ = game.drain_events();
            }

            ep_steps += 1;
            total_steps += 1;
        }

        let terminal_reward = rewards.consume();
        agent.end_episode(terminal_reward);

        let ep_score = extract_score(&game.observations());
        best_score = best_score.max(ep_score);
        scores.push(ep_score);
    }

    let elapsed_ms = started_at.elapsed().as_millis() as u64;
    let avg_score = if scores.is_empty() {
        0.0
    } else {
        scores.iter().map(|&s| s as f64).sum::<f64>() / (scores.len() as f64)
    };
    let tail_start = scores.len().saturating_sub(10);
    let last_scores = scores[tail_start..].to_vec();

    let resolved_states = sim_config.get("states").cloned().unwrap_or_else(|| {
        let raw = if matches!(input.algo, RlAlgo::Dqn) {
            blueprint.default_numeric_state_json
        } else {
            blueprint.default_state_json
        };
        serde_json::from_str(raw).unwrap_or_else(|_| json!([]))
    });
    let resolved_game_settings = sim_config
        .get("gameSettings")
        .cloned()
        .unwrap_or_else(|| json!({}));

    let policy_val = agent.export_policy_json();
    match input.algo {
        RlAlgo::QLearning => {
            let bytes = serde_json::to_vec(&policy_val)
                .map_err(|e| format!("Failed to serialize Q-table policy: {e}"))?;
            Ok(RlTrainOutput {
                artifact_bytes: bytes,
                format: input.algo.artifact_format(),
                actions,
                resolved_states,
                resolved_rewards,
                resolved_game_settings,
                tick_ms,
                episodes: scores.len(),
                total_steps,
                best_score,
                avg_score,
                last_scores,
                state_encoder: None,
                input_dim: None,
                layer_shape: None,
                elapsed_ms,
            })
        }
        RlAlgo::Dqn => {
            let exported = export_dqn_onnx(&policy_val)?;
            Ok(RlTrainOutput {
                artifact_bytes: exported.bytes,
                format: input.algo.artifact_format(),
                actions: exported.actions,
                resolved_states,
                resolved_rewards,
                resolved_game_settings,
                tick_ms,
                episodes: scores.len(),
                total_steps,
                best_score,
                avg_score,
                last_scores,
                state_encoder: Some(exported.state_encoder),
                input_dim: Some(exported.input_dim),
                layer_shape: Some(exported.layer_shape),
                elapsed_ms,
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trains_q_learning_and_exports_json_policy() {
        let out = fit_rl_model(RlTrainInput {
            game_id: "t-rex".into(),
            algo: RlAlgo::QLearning,
            actions: vec!["stand".into(), "jump".into(), "duck".into()],
            params: json!({ "maxEpisodes": 5, "alpha": 0.2 }),
            allowed_variables: None,
            states: None,
            rewards: None,
            game_settings: None,
            training_time_limit: Duration::from_secs(3),
            tick_ms: Some(50.0),
            seed: Some(42),
        })
        .expect("q-learning training should succeed");

        assert_eq!(out.format, "json");
        assert!(out.episodes >= 1);
        let parsed: Value = serde_json::from_slice(&out.artifact_bytes).expect("valid json");
        assert!(parsed.is_object());
    }

    #[test]
    fn trains_dqn_and_exports_valid_onnx() {
        let out = fit_rl_model(RlTrainInput {
            game_id: "t-rex".into(),
            algo: RlAlgo::Dqn,
            actions: vec!["stand".into(), "jump".into(), "duck".into()],
            params: json!({ "maxEpisodes": 3, "batchSize": 8, "hiddenUnits": 16 }),
            allowed_variables: None,
            states: None,
            rewards: None,
            game_settings: None,
            training_time_limit: Duration::from_secs(3),
            tick_ms: Some(50.0),
            seed: Some(7),
        })
        .expect("dqn training should succeed");

        assert_eq!(out.format, "onnx");
        assert!(!out.artifact_bytes.is_empty());
        assert!(out.state_encoder.is_some());
        assert!(out.episodes >= 1);
    }
}
