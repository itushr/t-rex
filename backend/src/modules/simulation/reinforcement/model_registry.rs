use std::collections::HashMap;

use serde_json::Value;

pub const MAX_POLICY_BYTES: usize = 16 * 1024 * 1024;
pub const MAX_QTABLE_STATES: usize = 250_000;
pub const MAX_STATE_KEY_LEN: usize = 512;
pub const MAX_ACTIONS: usize = 32;
pub const MAX_ACTION_LEN: usize = 64;

/// Strictly read-only isolated RL model interface for headless inference.
pub trait IsolatedRlModel: Send {
    fn predict(&self, state: &str, valid_actions: &[String]) -> String;
}

/// Immutable, validated tabular Q-Learning policy.
///
/// Matches `q_learning::QTable::predict` tie-breaking identically while avoiding
/// any heap insertion on unseen states during inference (preventing OOM DoS).
pub struct IsolatedQLearningModel {
    actions: Vec<String>,
    rows: HashMap<String, HashMap<String, f64>>,
}

impl IsolatedQLearningModel {
    pub fn from_policy_bytes(actions: Vec<String>, bytes: &[u8]) -> Result<Self, String> {
        if bytes.len() > MAX_POLICY_BYTES {
            return Err("Model policy exceeds maximum allowed size".into());
        }
        let raw_str = std::str::from_utf8(bytes)
            .map_err(|_| "Model policy payload is not valid UTF-8".to_string())?;
        let parsed: Value = serde_json::from_str(raw_str)
            .map_err(|e| format!("Invalid Q-table policy JSON: {e}"))?;
        let obj = parsed
            .as_object()
            .ok_or_else(|| "Q-table policy must be a JSON object".to_string())?;

        if obj.len() > MAX_QTABLE_STATES {
            return Err("Q-table exceeds maximum allowed state count".into());
        }

        let mut rows = HashMap::with_capacity(obj.len());
        for (state_key, action_map_val) in obj {
            if state_key.len() > MAX_STATE_KEY_LEN {
                return Err("Q-table state key exceeds maximum allowed length".into());
            }
            let action_map = action_map_val
                .as_object()
                .ok_or_else(|| "Q-table row must be a JSON object".to_string())?;
            if action_map.len() > MAX_ACTIONS {
                return Err("Q-table row exceeds maximum allowed action count".into());
            }

            let mut row = HashMap::with_capacity(action_map.len());
            for (act_key, q_val) in action_map {
                if act_key.len() > MAX_ACTION_LEN {
                    return Err("Q-table action key exceeds maximum allowed length".into());
                }
                let q = q_val
                    .as_f64()
                    .filter(|v| v.is_finite())
                    .ok_or_else(|| "Q-table contains non-numeric or non-finite value".to_string())?;
                row.insert(act_key.clone(), q);
            }
            rows.insert(state_key.clone(), row);
        }

        Ok(Self { actions, rows })
    }
}

impl IsolatedRlModel for IsolatedQLearningModel {
    fn predict(&self, state: &str, valid_actions: &[String]) -> String {
        let allowed = if valid_actions.is_empty() {
            &self.actions[..]
        } else {
            valid_actions
        };
        let Some(first) = allowed.first() else {
            return String::new();
        };
        let Some(vals) = self.rows.get(state) else {
            return first.clone();
        };

        let mut best = first.as_str();
        let mut max_v = f64::NEG_INFINITY;
        for a in allowed {
            let v = vals.get(a.as_str()).copied().unwrap_or(0.0);
            if v > max_v {
                max_v = v;
                best = a.as_str();
            }
        }
        best.to_string()
    }
}

/// Normalizes a reinforcement model type identifier or alias.
pub fn normalize_model_type(raw: &str) -> Option<&'static str> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "q-learning" | "q_learning" | "qlearning" | "q-table" | "q_table" => Some("q-learning"),
        _ => None,
    }
}

/// Resolves and constructs an isolated RL model from config and raw R2 policy bytes.
pub fn build_isolated_model(
    config: &Value,
    actions: Vec<String>,
    policy_bytes: &[u8],
) -> Result<Box<dyn IsolatedRlModel>, String> {
    let raw_model = config
        .get("model")
        .and_then(Value::as_str)
        .or_else(|| config.get("modelType").and_then(Value::as_str))
        .or_else(|| config.get("model_type").and_then(Value::as_str))
        .unwrap_or("");

    let canonical = normalize_model_type(raw_model)
        .ok_or_else(|| format!("Unsupported RL model type '{raw_model}'"))?;

    match canonical {
        "q-learning" => {
            let model = IsolatedQLearningModel::from_policy_bytes(actions, policy_bytes)?;
            Ok(Box::new(model))
        }
        other => Err(format!("Unsupported RL model type '{other}'")),
    }
}
