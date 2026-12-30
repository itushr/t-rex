use std::panic::{self, AssertUnwindSafe};
use std::time::Instant;

use game_shared::{
    DerivedContext, DerivedValue, FIXED_SUBSTEP, GameEngine, GameStatus, ObservationMap,
    ObservationValue,
};
use immitation_shared::{FeatureMap, FeatureValue};
use serde_json::{Value, json};

use super::game_registry::{GameBlueprint, build_headless_game, resolve_blueprint};
use super::model_registry::{MAX_ACTION_LEN, MAX_ACTIONS, MAX_POLICY_BYTES, build_isolated_model};
use super::{LimitingReason, SimulationError, SimulationEvent, SimulationLimits, SimulationResult};

const MAX_CONFIG_JSON_DEPTH: usize = 16;
const MAX_STATE_ENTRIES: usize = 64;
const MAX_DISCRETE_CASES: usize = 64;
const MAX_EXPR_LEN: usize = 1024;
const MAX_EXPR_NESTING: usize = 32;
const MIN_TICK_MS: f64 = 1.0;
const MAX_TICK_MS: f64 = 1000.0;
const DEADLINE_CHECK_STRIDE: u64 = 64;
const EVENT_DRAIN_STRIDE: u64 = 256;

pub struct IsolatedSimInput {
    pub game_id: String,
    pub config: Value,
    pub policy_bytes: Vec<u8>,
    pub limits: SimulationLimits,
    pub seed: Option<u64>,
}

/// Runs the simulation inside a code-isolated blocking task with panic containment,
/// strict resource bounds, and zero access to network/filesystem/DB state.
pub async fn run_isolated_simulation(
    input: IsolatedSimInput,
) -> Result<SimulationResult, SimulationError> {
    tokio::task::spawn_blocking(move || {
        let guarded = panic::catch_unwind(AssertUnwindSafe(|| execute_sandboxed(input, None)));
        match guarded {
            Ok(res) => res,
            Err(_) => Err(SimulationError::Internal(
                "Simulation terminated unexpectedly".into(),
            )),
        }
    })
    .await
    .map_err(|_| SimulationError::Internal("Simulation worker failed to complete".into()))?
}

/// Runs the isolated simulation and invokes `on_event` whenever an episode starts or finishes.
pub async fn run_isolated_simulation_with_events(
    input: IsolatedSimInput,
    on_event: Box<dyn FnMut(SimulationEvent) + Send>,
) -> Result<SimulationResult, SimulationError> {
    tokio::task::spawn_blocking(move || {
        let guarded =
            panic::catch_unwind(AssertUnwindSafe(|| execute_sandboxed(input, Some(on_event))));
        match guarded {
            Ok(res) => res,
            Err(_) => Err(SimulationError::Internal(
                "Simulation terminated unexpectedly".into(),
            )),
        }
    })
    .await
    .map_err(|_| SimulationError::Internal("Simulation worker failed to complete".into()))?
}

fn execute_sandboxed(
    input: IsolatedSimInput,
    on_event: Option<Box<dyn FnMut(SimulationEvent) + Send>>,
) -> Result<SimulationResult, SimulationError> {
    if input.limits.episodes_limit == 0 {
        return Err(SimulationError::BadRequest(
            "episodes_limit must be at least 1".into(),
        ));
    }
    if input.limits.time_limit.is_zero() {
        return Err(SimulationError::BadRequest(
            "time_limit must be greater than zero".into(),
        ));
    }
    if input.policy_bytes.len() > MAX_POLICY_BYTES {
        return Err(SimulationError::BadRequest(
            "Model policy artifact exceeds maximum size limit".into(),
        ));
    }

    validate_json_depth(&input.config, MAX_CONFIG_JSON_DEPTH)
        .map_err(SimulationError::BadRequest)?;

    let blueprint = resolve_blueprint(&input.game_id).ok_or_else(|| {
        SimulationError::Unsupported(format!("Unsupported game '{}'", input.game_id))
    })?;

    let actions = resolve_actions(&input.config, blueprint).map_err(SimulationError::BadRequest)?;
    let tick_ms = resolve_tick_ms(&input.config, blueprint);
    let derived = build_derived_context(&input.config, blueprint)
        .map_err(SimulationError::BadRequest)?;
    let model = build_isolated_model(&input.config, actions.clone(), &input.policy_bytes)
        .map_err(SimulationError::BadRequest)?;
    let mut game = build_headless_game(blueprint, &input.config, input.seed)
        .map_err(SimulationError::BadRequest)?;

    Ok(run_loop(
        game.as_mut(),
        &derived,
        model.as_ref(),
        &actions,
        tick_ms,
        input.limits,
        on_event,
    ))
}

fn run_loop(
    game: &mut dyn GameEngine,
    derived: &DerivedContext,
    model: &dyn super::model_registry::IsolatedRlModel,
    actions: &[String],
    tick_ms: f64,
    limits: SimulationLimits,
    mut on_event: Option<Box<dyn FnMut(SimulationEvent) + Send>>,
) -> SimulationResult {
    let tick_secs = tick_ms / 1000.0;
    let total = limits.episodes_limit;
    let mut scores: Vec<u32> = Vec::with_capacity(total.min(1024));
    let mut total_steps: u64 = 0;
    let mut any_timed_out = false;

    // Timer strictly measures simulation/autoplaying time (excludes DB & R2 fetch and setup).
    let global_deadline = Instant::now() + limits.time_limit;

    for episode_idx in 0..total {
        if !limits.per_episode_time_limit && episode_idx > 0 && Instant::now() >= global_deadline {
            return SimulationResult {
                limiting: LimitingReason::Time,
                scores,
            };
        }

        if let Some(cb) = on_event.as_deref_mut() {
            cb(SimulationEvent::EpisodeStarted {
                episode: episode_idx + 1,
                total,
            });
        }

        let ep_start = Instant::now();
        let ep_deadline = if limits.per_episode_time_limit {
            ep_start + limits.time_limit
        } else {
            global_deadline
        };

        if episode_idx == 0 {
            game.start();
        } else {
            game.restart();
        }
        let _ = game.drain_events();

        let mut episode_steps: u64 = 0;
        let mut timed_out = false;

        while game.status() == GameStatus::Playing {
            if total_steps % DEADLINE_CHECK_STRIDE == 0 && Instant::now() >= ep_deadline {
                timed_out = true;
                break;
            }

            let obs = game.observations();
            let valid = filter_valid_actions(game, actions);
            let chosen = if model.uses_features() {
                let f_map = build_feature_map(derived, &obs);
                model.predict("", Some(&f_map), &valid)
            } else {
                let state_key = derived.eval_state_key(&obs);
                model.predict(&state_key, None, &valid)
            };
            if !chosen.is_empty() {
                let _ = game.dispatch_control(&chosen, true);
            }

            advance_tick_1x(game, tick_secs);

            total_steps += 1;
            episode_steps += 1;
            if total_steps % EVENT_DRAIN_STRIDE == 0 {
                let _ = game.drain_events();
            }
        }

        let _ = game.drain_events();

        let ep_elapsed_ms = ep_start.elapsed().as_millis() as u64;
        let ep_score = extract_score(&game.observations());

        if timed_out {
            any_timed_out = true;
            if !limits.per_episode_time_limit {
                if episode_steps > 0 {
                    scores.push(ep_score);
                }
                if let Some(cb) = on_event.as_deref_mut() {
                    cb(SimulationEvent::EpisodeFinished {
                        episode: episode_idx + 1,
                        total,
                        score: ep_score,
                        timed_out: true,
                        elapsed_ms: ep_elapsed_ms,
                    });
                }
                return SimulationResult {
                    limiting: LimitingReason::Time,
                    scores,
                };
            }
        }

        scores.push(ep_score);
        if let Some(cb) = on_event.as_deref_mut() {
            cb(SimulationEvent::EpisodeFinished {
                episode: episode_idx + 1,
                total,
                score: ep_score,
                timed_out,
                elapsed_ms: ep_elapsed_ms,
            });
        }
    }

    SimulationResult {
        limiting: if any_timed_out {
            LimitingReason::Time
        } else {
            LimitingReason::Episode
        },
        scores,
    }
}

pub(crate) fn advance_tick_1x(game: &mut dyn GameEngine, tick_secs: f64) {
    const EPS: f64 = 1e-9;
    let mut rem = tick_secs;
    while rem > EPS && game.status() == GameStatus::Playing {
        let slice = if rem <= FIXED_SUBSTEP + EPS {
            rem
        } else {
            FIXED_SUBSTEP
        };
        game.step(slice);
        rem -= slice;
    }
}

pub(crate) fn filter_valid_actions(game: &dyn GameEngine, configured: &[String]) -> Vec<String> {
    let raw_valid = game.valid_controls();
    if configured.is_empty() {
        return raw_valid.into_iter().map(String::from).collect();
    }
    let filtered: Vec<String> = raw_valid
        .into_iter()
        .filter(|ctrl| configured.iter().any(|a| a == ctrl))
        .map(String::from)
        .collect();
    if filtered.is_empty() {
        configured.to_vec()
    } else {
        filtered
    }
}

pub(crate) fn extract_score(obs: &ObservationMap) -> u32 {
    for entry in &obs.entries {
        if entry.key == "score" {
            if let ObservationValue::Number(n) = entry.value {
                if n.is_finite() && n >= 0.0 {
                    return n.round() as u32;
                }
            }
        }
    }
    0
}

pub(crate) fn resolve_actions(config: &Value, blueprint: &GameBlueprint) -> Result<Vec<String>, String> {
    if let Some(arr) = config.get("actions").and_then(Value::as_array) {
        if arr.len() > MAX_ACTIONS {
            return Err("Configured actions list exceeds maximum allowed size".into());
        }
        let mut out = Vec::with_capacity(arr.len());
        for item in arr {
            let Some(s) = item.as_str() else {
                return Err("Action entries must be strings".into());
            };
            let trimmed = s.trim();
            if trimmed.is_empty() || trimmed.len() > MAX_ACTION_LEN {
                return Err("Invalid action name in model config".into());
            }
            out.push(trimmed.to_string());
        }
        if !out.is_empty() {
            return Ok(out);
        }
    }
    Ok(blueprint
        .default_actions
        .iter()
        .map(|s| (*s).to_string())
        .collect())
}

pub(crate) fn resolve_tick_ms(config: &Value, blueprint: &GameBlueprint) -> f64 {
    let raw = config
        .get("rl")
        .and_then(|v| v.get("tickMs").or_else(|| v.get("tick_ms")))
        .and_then(Value::as_f64);
    match raw {
        Some(v) if v.is_finite() && v > 0.0 => v.clamp(MIN_TICK_MS, MAX_TICK_MS),
        _ => blueprint.default_tick_ms.clamp(MIN_TICK_MS, MAX_TICK_MS),
    }
}

fn build_feature_map(derived: &DerivedContext, obs: &ObservationMap) -> FeatureMap {
    let env = derived.build_env(obs);
    let mut map = FeatureMap::new();
    for (k, v) in env {
        let fv = match v {
            DerivedValue::Number(n) => FeatureValue::Number(n),
            DerivedValue::Bool(b) => FeatureValue::Bool(b),
            DerivedValue::Text(s) => FeatureValue::Text(s),
        };
        map.insert(k, fv);
    }
    map
}

pub(crate) fn normalize_spec_entries(raw: &Value, err_label: &str) -> Result<Vec<Value>, String> {
    if let Some(arr) = raw.as_array() {
        if arr.len() > MAX_STATE_ENTRIES {
            return Err(format!("{err_label} exceeds maximum entry count"));
        }
        return Ok(arr.clone());
    }
    if let Some(map) = raw.as_object() {
        if map.len() > MAX_STATE_ENTRIES {
            return Err(format!("{err_label} exceeds maximum entry count"));
        }
        return Ok(map
            .iter()
            .map(|(name, expr)| json!({ "name": name, "expr": expr }))
            .collect());
    }
    Ok(Vec::new())
}

pub(crate) fn build_derived_context(
    config: &Value,
    blueprint: &GameBlueprint,
) -> Result<DerivedContext, String> {
    let mut ctx = DerivedContext::default();
    ctx.set_allowed_observations(Some(
        blueprint
            .allowed_observations
            .iter()
            .map(|s| (*s).to_string())
            .collect(),
    ));

    // 1. Shared variables (evaluated before both imitation features and RL state).
    if let Some(raw_vars) = config
        .get("variables")
        .or_else(|| config.get("variableSpecs"))
        .or_else(|| config.get("variable_specs"))
    {
        let normalized_vars = normalize_spec_entries(raw_vars, "Variable specification")?;
        if !normalized_vars.is_empty() {
            validate_states_spec(&normalized_vars)?;
            let var_json = serde_json::to_string(&normalized_vars)
                .map_err(|e| format!("Failed to serialize variables: {e}"))?;
            ctx.set_variables_json(&var_json)?;
        }
    } else if blueprint.default_variables_json != "{}" {
        ctx.set_variables_json(blueprint.default_variables_json)?;
    }

    // 2. Imitation features.
    if let Some(raw_feats) = config.get("featureSpecs").or_else(|| config.get("feature_specs")) {
        let normalized_feats = normalize_spec_entries(raw_feats, "Feature specification")?;
        if !normalized_feats.is_empty() {
            validate_states_spec(&normalized_feats)?;
            let feat_json = serde_json::to_string(&normalized_feats)
                .map_err(|e| format!("Failed to serialize featureSpecs: {e}"))?;
            ctx.set_features_json(&feat_json)?;
        } else {
            ctx.set_features_json(blueprint.default_features_json)?;
        }
    } else {
        ctx.set_features_json(blueprint.default_features_json)?;
    }

    // 3. Reinforcement learning state.
    let Some(raw_states) = config.get("states") else {
        let use_numeric = config
            .get("stateType")
            .or_else(|| config.get("state_type"))
            .and_then(Value::as_str)
            .map(|s| s.eq_ignore_ascii_case("numeric"))
            .unwrap_or_else(|| {
                config
                    .get("model")
                    .or_else(|| config.get("modelType"))
                    .and_then(Value::as_str)
                    .map(|m| m.eq_ignore_ascii_case("dqn"))
                    .unwrap_or(false)
            });
        ctx.set_state_json(if use_numeric {
            blueprint.default_numeric_state_json
        } else {
            blueprint.default_state_json
        })?;
        return Ok(ctx);
    };

    let ordered_states = normalize_states_spec(config, raw_states, blueprint)?;
    validate_states_spec(&ordered_states)?;
    let state_json = serde_json::to_string(&ordered_states)
        .map_err(|e| format!("Failed to serialize state spec: {e}"))?;
    ctx.set_state_json(&state_json)?;
    Ok(ctx)
}

fn normalize_states_spec(
    config: &Value,
    raw_states: &Value,
    blueprint: &GameBlueprint,
) -> Result<Vec<Value>, String> {
    if let Some(arr) = raw_states.as_array() {
        if arr.len() > MAX_STATE_ENTRIES {
            return Err("State specification exceeds maximum entry count".into());
        }
        return Ok(arr.clone());
    }

    let Some(map) = raw_states.as_object() else {
        return Err("Model config 'states' must be an object or array".into());
    };
    if map.len() > MAX_STATE_ENTRIES {
        return Err("State specification exceeds maximum entry count".into());
    }

    // Preserve exact feature key order matching frontend `resolveSavedStates`.
    let mut order: Vec<String> = Vec::with_capacity(map.len());
    if let Some(features) = config.get("features").and_then(Value::as_array) {
        for f in features {
            if let Some(k) = f.as_str() {
                if map.contains_key(k) && !order.iter().any(|x| x == k) {
                    order.push(k.to_string());
                }
            }
        }
    }
    for &k in blueprint.default_state_order {
        if map.contains_key(k) && !order.iter().any(|x| x == k) {
            order.push(k.to_string());
        }
    }
    for k in map.keys() {
        if !order.iter().any(|x| x == k) {
            order.push(k.clone());
        }
    }

    let mut out = Vec::with_capacity(order.len());
    for name in order {
        if let Some(expr) = map.get(&name) {
            out.push(json!({ "name": name, "expr": expr }));
        }
    }
    Ok(out)
}

pub(crate) fn validate_states_spec(entries: &[Value]) -> Result<(), String> {
    if entries.len() > MAX_STATE_ENTRIES {
        return Err("State specification exceeds maximum entry count".into());
    }
    for entry in entries {
        let expr_val = entry.get("expr").unwrap_or(entry);
        match expr_val {
            Value::String(s) => validate_expr_string(s)?,
            Value::Bool(_) | Value::Number(_) => {}
            Value::Object(obj) => {
                if let Some(cases) = obj.get("discrete").and_then(Value::as_array) {
                    if cases.len() > MAX_DISCRETE_CASES {
                        return Err("Discrete state exceeds maximum case count".into());
                    }
                    for c in cases {
                        let when = c
                            .get("when")
                            .and_then(Value::as_str)
                            .ok_or_else(|| "Discrete case missing 'when' string".to_string())?;
                        validate_expr_string(when)?;
                    }
                }
            }
            _ => return Err("Invalid expression entry in state specification".into()),
        }
    }
    Ok(())
}

fn validate_expr_string(expr: &str) -> Result<(), String> {
    if expr.len() > MAX_EXPR_LEN {
        return Err("Expression exceeds maximum allowed length".into());
    }
    let mut depth: usize = 0;
    let mut ternaries: usize = 0;
    for b in expr.bytes() {
        match b {
            b'(' => {
                depth += 1;
                if depth > MAX_EXPR_NESTING {
                    return Err("Expression exceeds maximum nesting depth".into());
                }
            }
            b')' => depth = depth.saturating_sub(1),
            b'?' => {
                ternaries += 1;
                if ternaries > MAX_EXPR_NESTING {
                    return Err("Expression exceeds maximum ternary depth".into());
                }
            }
            _ => {}
        }
    }
    Ok(())
}

fn validate_json_depth(val: &Value, max_depth: usize) -> Result<(), String> {
    if max_depth == 0 {
        return Err("Model config JSON exceeds maximum nesting depth".into());
    }
    match val {
        Value::Array(arr) => {
            for item in arr {
                validate_json_depth(item, max_depth - 1)?;
            }
        }
        Value::Object(map) => {
            for v in map.values() {
                validate_json_depth(v, max_depth - 1)?;
            }
        }
        _ => {}
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    fn minimal_q_config(extra_settings: Value) -> Value {
        json!({
            "model": "q-learning",
            "modelType": "q_learning",
            "actions": ["stand", "jump", "duck"],
            "gameSettings": extra_settings,
            "rl": { "tickMs": 10 }
        })
    }

    #[tokio::test]
    async fn stops_at_episode_limit_and_returns_scores() {
        let input = IsolatedSimInput {
            game_id: "t-rex".into(),
            config: minimal_q_config(json!({ "cactus": true, "bird": true, "nightMode": true })),
            policy_bytes: b"{}".to_vec(),
            limits: SimulationLimits {
                time_limit: Duration::from_secs(5),
                episodes_limit: 3,
                per_episode_time_limit: false,
            },
            seed: Some(42),
        };

        let res = run_isolated_simulation(input).await.expect("simulation should succeed");
        assert_eq!(res.limiting, LimitingReason::Episode);
        assert_eq!(res.scores.len(), 3);
        assert!(res.scores.iter().all(|&s| s > 0));
    }

    #[tokio::test]
    async fn applies_game_config_and_hits_time_limit_when_no_obstacles() {
        // Verify gameSettings are applied onto the headless engine while rendering/sound stay false.
        let cfg = minimal_q_config(json!({
            "cactus": false,
            "bird": false,
            "nightMode": false,
            "rendering": true,
            "sound": true
        }));
        let bp = resolve_blueprint("t-rex").expect("t-rex blueprint");
        let game = build_headless_game(bp, &cfg, Some(7)).expect("build game");
        assert_eq!(game.get_setting("cactus"), Some(game_shared::SettingValue::Bool(false)));
        assert_eq!(game.get_setting("bird"), Some(game_shared::SettingValue::Bool(false)));
        assert_eq!(game.get_setting("nightMode"), Some(game_shared::SettingValue::Bool(false)));
        assert_eq!(game.get_setting("rendering"), Some(game_shared::SettingValue::Bool(false)));
        assert_eq!(game.get_setting("sound"), Some(game_shared::SettingValue::Bool(false)));

        // With cactus=false and bird=false, the dino cannot die — verifies time_limit terminates cleanly.
        let start = Instant::now();
        let input = IsolatedSimInput {
            game_id: "t-rex".into(),
            config: cfg,
            policy_bytes: b"{}".to_vec(),
            limits: SimulationLimits {
                time_limit: Duration::from_millis(40),
                episodes_limit: 1,
                per_episode_time_limit: false,
            },
            seed: Some(7),
        };

        let res = run_isolated_simulation(input).await.expect("simulation should succeed");
        let elapsed = start.elapsed();

        assert_eq!(res.limiting, LimitingReason::Time);
        assert_eq!(res.scores.len(), 1);
        assert!(res.scores[0] > 0);
        assert!(elapsed < Duration::from_millis(500));
    }

    #[tokio::test]
    async fn rejects_malicious_policy_and_config_safely() {
        // Non-finite / invalid Q-table value
        let bad_policy = IsolatedSimInput {
            game_id: "t-rex".into(),
            config: minimal_q_config(json!({})),
            policy_bytes: br#"{"s1": {"jump": "not_a_number"}}"#.to_vec(),
            limits: SimulationLimits {
                time_limit: Duration::from_secs(1),
                episodes_limit: 1,
                per_episode_time_limit: false,
            },
            seed: Some(1),
        };
        assert!(run_isolated_simulation(bad_policy).await.is_err());

        // Deeply nested expression DoS
        let deep_expr = format!("{}1{}", "(".repeat(40), ")".repeat(40));
        let bad_expr = IsolatedSimInput {
            game_id: "t-rex".into(),
            config: json!({
                "model": "q-learning",
                "states": [{ "name": "evil", "expr": deep_expr }]
            }),
            policy_bytes: b"{}".to_vec(),
            limits: SimulationLimits {
                time_limit: Duration::from_secs(1),
                episodes_limit: 1,
                per_episode_time_limit: false,
            },
            seed: Some(1),
        };
        assert!(run_isolated_simulation(bad_expr).await.is_err());

        // Banned observation (not in allowed_observations) rejected in states & variables
        let banned_obs_state = IsolatedSimInput {
            game_id: "t-rex".into(),
            config: json!({
                "model": "q-learning",
                "states": [{ "name": "cheat", "expr": "high_score > 10" }]
            }),
            policy_bytes: b"{}".to_vec(),
            limits: SimulationLimits {
                time_limit: Duration::from_secs(1),
                episodes_limit: 1,
                per_episode_time_limit: false,
            },
            seed: Some(1),
        };
        assert!(run_isolated_simulation(banned_obs_state).await.is_err());

        let banned_obs_var = IsolatedSimInput {
            game_id: "t-rex".into(),
            config: json!({
                "model": "q-learning",
                "variables": { "cheat": "high_score" }
            }),
            policy_bytes: b"{}".to_vec(),
            limits: SimulationLimits {
                time_limit: Duration::from_secs(1),
                episodes_limit: 1,
                per_episode_time_limit: false,
            },
            seed: Some(1),
        };
        assert!(run_isolated_simulation(banned_obs_var).await.is_err());
    }

    #[tokio::test]
    async fn simulates_dqn_and_random_forest_onnx_models() {
        use crate::modules::export::onnx::{export_dqn_onnx, export_random_forest_onnx};
        use dqn::{DqnAgent, DqnConfig};
        use immitation_shared::{Dataset, ImitationModel};
        use random_forest::{RandomForestClassifier, RandomForestConfig};
        use rl_shared::RlAgent;

        // 1. DQN ONNX simulation
        let mut dqn_agent = DqnAgent::new(DqnConfig {
            input_dim: 16,
            hidden_units: 8,
            seed: Some(9),
            ..Default::default()
        });
        let _ = dqn_agent.select_action("none|false|none", &[]);
        let dqn_onnx = export_dqn_onnx(&dqn_agent.export_policy_json()).unwrap();
        let dqn_res = run_isolated_simulation(IsolatedSimInput {
            game_id: "t-rex".into(),
            config: json!({
                "model": "dqn",
                "modelType": "dqn",
                "format": "onnx",
                "actions": dqn_onnx.actions,
                "classes": dqn_onnx.actions,
                "stateEncoder": dqn_onnx.state_encoder,
                "rl": { "tickMs": 10 }
            }),
            policy_bytes: dqn_onnx.bytes,
            limits: SimulationLimits {
                time_limit: Duration::from_secs(5),
                episodes_limit: 2,
                per_episode_time_limit: false,
            },
            seed: Some(13),
        })
        .await
        .expect("DQN ONNX simulation should succeed");
        assert_eq!(dqn_res.limiting, LimitingReason::Episode);
        assert_eq!(dqn_res.scores.len(), 2);

        // 2. Random Forest ONNX simulation
        let csv = "\
time_to_impact,obstacle1_type,jumping,action
0.18,CACTUS_SMALL,false,jump
0.20,CACTUS_LARGE,false,jump
0.21,PTERODACTYL,false,duck
0.85,none,false,stand
0.90,CACTUS_SMALL,false,stand
";
        let ds = Dataset::from_csv(csv, None, None).unwrap();
        let mut rf = RandomForestClassifier::new(RandomForestConfig {
            n_estimators: 5,
            seed: Some(3),
            ..Default::default()
        });
        rf.fit(&ds).unwrap();
        let rf_bytes = export_random_forest_onnx(&rf).unwrap();
        let rf_res = run_isolated_simulation(IsolatedSimInput {
            game_id: "t-rex".into(),
            config: json!({
                "model": "random-forest",
                "modelType": "random_forest",
                "learningType": "imitation",
                "format": "onnx",
                "classes": rf.classes,
                "actions": rf.classes,
                "encoder": rf.encoder,
                "featureSpecs": {
                    "speed": "speed",
                    "jumping": "jumping",
                    "obstacle1_x": "obstacle1_x",
                    "obstacle1_type": "obstacle1_type",
                    "obstacle1_dist": "obstacle1_x < 0 ? -1 : max(0, obstacle1_x - dino_x)",
                    "time_to_impact": "obstacle1_x < 0 || speed <= 0 ? -1 : obstacle1_dist / speed"
                },
                "rl": { "tickMs": 10 }
            }),
            policy_bytes: rf_bytes,
            limits: SimulationLimits {
                time_limit: Duration::from_secs(5),
                episodes_limit: 2,
                per_episode_time_limit: false,
            },
            seed: Some(17),
        })
        .await
        .expect("Random Forest ONNX simulation should succeed");
        assert_eq!(rf_res.limiting, LimitingReason::Episode);
        assert_eq!(rf_res.scores.len(), 2);

        // 3. Decision Tree ONNX simulation with object featureSpecs
        use crate::modules::export::onnx::export_decision_tree_onnx;
        use decision_tree::{DecisionTreeClassifier, DecisionTreeConfig};
        let mut dt = DecisionTreeClassifier::new(DecisionTreeConfig::default());
        dt.fit(&ds).unwrap();
        let dt_bytes = export_decision_tree_onnx(&dt).unwrap();
        let dt_res = run_isolated_simulation(IsolatedSimInput {
            game_id: "t-rex".into(),
            config: json!({
                "model": "decision-tree",
                "modelType": "decision_tree",
                "learningType": "imitation",
                "format": "onnx",
                "classes": dt.classes,
                "actions": dt.classes,
                "encoder": dt.encoder,
                "featureSpecs": {
                    "speed": "speed",
                    "jumping": "jumping",
                    "obstacle1_x": "obstacle1_x",
                    "obstacle1_type": "obstacle1_type",
                    "obstacle1_dist": "obstacle1_x < 0 ? -1 : max(0, obstacle1_x - dino_x)",
                    "time_to_impact": "obstacle1_x < 0 || speed <= 0 ? -1 : obstacle1_dist / speed"
                }
            }),
            policy_bytes: dt_bytes,
            limits: SimulationLimits {
                time_limit: Duration::from_secs(5),
                episodes_limit: 1,
                per_episode_time_limit: false,
            },
            seed: Some(21),
        })
        .await
        .expect("Decision Tree ONNX simulation should succeed");
        assert_eq!(dt_res.limiting, LimitingReason::Episode);
        assert_eq!(dt_res.scores.len(), 1);
    }
}
