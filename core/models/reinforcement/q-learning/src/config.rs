use rl_shared::{ParamDescriptor, ParamKind, ParamValue};
use serde::{Deserialize, Serialize};

fn default_actions() -> Vec<String> { vec!["stand".into(), "jump".into(), "duck".into()] }
fn default_alpha() -> f64 { 0.15 }
fn default_gamma() -> f64 { 0.95 }
fn default_epsilon() -> f64 { 1.0 }
fn default_min_epsilon() -> f64 { 0.05 }
fn default_epsilon_decay() -> f64 { 0.995 }
fn default_true() -> bool { true }
fn default_n_step() -> usize { 1 }

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct QConfig {
    #[serde(default = "default_actions")]
    pub actions: Vec<String>,
    #[serde(default = "default_alpha")]
    pub alpha: f64,
    #[serde(default = "default_gamma")]
    pub gamma: f64,
    #[serde(default = "default_epsilon")]
    pub epsilon: f64,
    #[serde(default = "default_min_epsilon", alias = "minEpsilon")]
    pub min_epsilon: f64,
    #[serde(default = "default_epsilon_decay", alias = "epsilonDecay")]
    pub epsilon_decay: f64,
    #[serde(default = "default_true", alias = "epsilonEnabled")]
    pub epsilon_enabled: bool,
    #[serde(default = "default_n_step", alias = "nStep")]
    pub n_step: usize,
    #[serde(default, alias = "dropDeadFrame")]
    pub drop_dead_frame: bool,
    #[serde(default)]
    pub seed: Option<u64>,
}

impl Default for QConfig {
    fn default() -> Self {
        Self {
            actions: default_actions(),
            alpha: default_alpha(),
            gamma: default_gamma(),
            epsilon: default_epsilon(),
            min_epsilon: default_min_epsilon(),
            epsilon_decay: default_epsilon_decay(),
            epsilon_enabled: true,
            n_step: default_n_step(),
            drop_dead_frame: false,
            seed: None,
        }
    }
}

pub fn q_params_schema() -> Vec<ParamDescriptor> {
    vec![
        ParamDescriptor { key: "alpha", kind: ParamKind::Number, label: "Learning Rate (α)" },
        ParamDescriptor { key: "gamma", kind: ParamKind::Number, label: "Discount Factor (γ)" },
        ParamDescriptor { key: "epsilon", kind: ParamKind::Number, label: "Epsilon (ε)" },
        ParamDescriptor { key: "minEpsilon", kind: ParamKind::Number, label: "Min Epsilon" },
        ParamDescriptor { key: "epsilonDecay", kind: ParamKind::Number, label: "Epsilon Decay" },
        ParamDescriptor { key: "epsilonEnabled", kind: ParamKind::Bool, label: "Epsilon Exploration" },
        ParamDescriptor { key: "nStep", kind: ParamKind::Number, label: "N-Step Horizon" },
        ParamDescriptor { key: "dropDeadFrame", kind: ParamKind::Bool, label: "Drop Dead Frame" },
        ParamDescriptor { key: "actions", kind: ParamKind::StringList, label: "Actions" },
    ]
}

pub fn clamp_alpha(v: f64) -> f64 { v.clamp(0.001, 1.0) }
pub fn clamp_gamma(v: f64) -> f64 { v.clamp(0.0, 0.9999) }

pub fn param_not_found(key: &str) -> Result<(), String> {
    Err(format!("Invalid Q-learning param or type for '{key}'"))
}

pub fn is_valid_action_list(v: &ParamValue) -> Option<Vec<String>> {
    match v {
        ParamValue::StringList(list) if !list.is_empty() => Some(list.clone()),
        _ => None,
    }
}
