use crate::agent::QLearningAgent;
use crate::config::{clamp_alpha, clamp_gamma, is_valid_action_list, param_not_found};
use rl_shared::ParamValue;

pub fn get_q_param(agent: &QLearningAgent, key: &str) -> Option<ParamValue> {
    match key {
        "alpha" => Some(ParamValue::Number(agent.config.alpha)),
        "gamma" => Some(ParamValue::Number(agent.config.gamma)),
        "epsilon" => Some(ParamValue::Number(agent.exploration.epsilon)),
        "minEpsilon" => Some(ParamValue::Number(agent.exploration.min_epsilon)),
        "epsilonDecay" => Some(ParamValue::Number(agent.exploration.epsilon_decay)),
        "epsilonEnabled" => Some(ParamValue::Bool(agent.exploration.enabled)),
        "nStep" => Some(ParamValue::Number(agent.buffer.n as f64)),
        "dropDeadFrame" => Some(ParamValue::Bool(agent.config.drop_dead_frame)),
        "actions" => Some(ParamValue::StringList(agent.config.actions.clone())),
        _ => None,
    }
}

pub fn set_q_param(agent: &mut QLearningAgent, key: &str, value: ParamValue) -> Result<(), String> {
    match (key, &value) {
        ("alpha", ParamValue::Number(v)) => agent.config.alpha = clamp_alpha(*v),
        ("gamma", ParamValue::Number(v)) => {
            let g = clamp_gamma(*v);
            agent.config.gamma = g;
            agent.buffer.gamma = g;
        }
        ("epsilon", ParamValue::Number(v)) => agent.exploration.epsilon = v.clamp(0.0, 1.0),
        ("minEpsilon", ParamValue::Number(v)) => agent.exploration.min_epsilon = v.clamp(0.0, 1.0),
        ("epsilonDecay", ParamValue::Number(v)) => agent.exploration.epsilon_decay = v.clamp(0.0, 1.0),
        ("epsilonEnabled", ParamValue::Bool(v)) => agent.exploration.enabled = *v,
        ("nStep", ParamValue::Number(v)) => {
            let n = (*v as usize).max(1);
            agent.config.n_step = n;
            agent.buffer.n = n;
        }
        ("dropDeadFrame", ParamValue::Bool(v)) => agent.config.drop_dead_frame = *v,
        ("actions", _) => {
            if let Some(a) = is_valid_action_list(&value) {
                agent.config.actions = a;
            } else {
                return param_not_found(key);
            }
        }
        _ => return param_not_found(key),
    }
    Ok(())
}
