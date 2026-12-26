use crate::agent::DqnAgent;
use crate::config::{is_valid_action_list, param_not_found};
use rl_shared::ParamValue;

pub fn get_dqn_param(agent: &DqnAgent, key: &str) -> Option<ParamValue> {
    match key {
        "learningRate" | "learning_rate" | "alpha" => Some(ParamValue::Number(agent.config.learning_rate)),
        "gamma" => Some(ParamValue::Number(agent.config.gamma)),
        "hiddenUnits" | "hidden_units" => Some(ParamValue::Number(agent.config.hidden_units as f64)),
        "inputDim" | "input_dim" => Some(ParamValue::Number(agent.config.input_dim as f64)),
        "batchSize" | "batch_size" => Some(ParamValue::Number(agent.config.batch_size as f64)),
        "replayCapacity" | "replay_capacity" => Some(ParamValue::Number(agent.config.replay_capacity as f64)),
        "targetSyncSteps" | "target_sync_steps" => Some(ParamValue::Number(agent.config.target_sync_steps as f64)),
        "epsilon" => Some(ParamValue::Number(agent.exploration.epsilon)),
        "minEpsilon" | "min_epsilon" => Some(ParamValue::Number(agent.exploration.min_epsilon)),
        "epsilonDecay" | "epsilon_decay" => Some(ParamValue::Number(agent.exploration.epsilon_decay)),
        "epsilonEnabled" | "epsilon_enabled" => Some(ParamValue::Bool(agent.exploration.enabled)),
        "dropDeadFrame" | "drop_dead_frame" => Some(ParamValue::Bool(agent.config.drop_dead_frame)),
        "actions" => Some(ParamValue::StringList(agent.config.actions.clone())),
        _ => None,
    }
}

pub fn set_dqn_param(agent: &mut DqnAgent, key: &str, value: ParamValue) -> Result<(), String> {
    match (key, &value) {
        ("learningRate" | "learning_rate" | "alpha", ParamValue::Number(v)) if v.is_finite() => {
            agent.config.learning_rate = v.clamp(0.00005, 0.1);
        }
        ("gamma", ParamValue::Number(v)) if v.is_finite() => {
            agent.config.gamma = v.clamp(0.0, 0.9999);
        }
        ("hiddenUnits" | "hidden_units", ParamValue::Number(v)) if v.is_finite() => {
            let next = ((*v).round() as usize).clamp(4, 256);
            if next != agent.config.hidden_units {
                agent.config.hidden_units = next;
                agent.rebuild_networks();
            }
        }
        ("batchSize" | "batch_size", ParamValue::Number(v)) if v.is_finite() => {
            agent.config.batch_size = ((*v).round() as usize).clamp(4, 256);
        }
        ("replayCapacity" | "replay_capacity", ParamValue::Number(v)) if v.is_finite() => {
            let cap = ((*v).round() as usize).clamp(64, 50_000);
            agent.config.replay_capacity = cap;
            agent.replay.set_capacity(cap);
        }
        ("targetSyncSteps" | "target_sync_steps", ParamValue::Number(v)) if v.is_finite() => {
            agent.config.target_sync_steps = ((*v).round() as usize).clamp(1, 5000);
        }
        ("epsilon", ParamValue::Number(v)) if v.is_finite() => {
            let e = v.clamp(0.0, 1.0);
            agent.config.epsilon = e;
            agent.exploration.epsilon = e;
            agent.exploration.initial_epsilon = e;
        }
        ("minEpsilon" | "min_epsilon", ParamValue::Number(v)) if v.is_finite() => {
            let e = v.clamp(0.0, 1.0);
            agent.config.min_epsilon = e;
            agent.exploration.min_epsilon = e;
        }
        ("epsilonDecay" | "epsilon_decay", ParamValue::Number(v)) if v.is_finite() => {
            let e = v.clamp(0.0, 1.0);
            agent.config.epsilon_decay = e;
            agent.exploration.epsilon_decay = e;
        }
        ("epsilonEnabled" | "epsilon_enabled", ParamValue::Bool(b)) => {
            agent.config.epsilon_enabled = *b;
            agent.exploration.enabled = *b;
        }
        ("dropDeadFrame" | "drop_dead_frame", ParamValue::Bool(b)) => {
            agent.config.drop_dead_frame = *b;
        }
        ("actions", _) => {
            if let Some(a) = is_valid_action_list(&value) {
                if a != agent.config.actions {
                    agent.config.actions = a;
                    agent.rebuild_networks();
                }
            } else {
                return param_not_found(key);
            }
        }
        _ => return param_not_found(key),
    }
    Ok(())
}
