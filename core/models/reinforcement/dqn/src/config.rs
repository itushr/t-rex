use rl_shared::{ParamDescriptor, ParamKind, ParamValue};
use serde::{Deserialize, Serialize};

fn default_actions() -> Vec<String> {
    vec!["stand".into(), "jump".into(), "duck".into()]
}
fn default_lr() -> f64 {
    0.002
}
fn default_gamma() -> f64 {
    0.95
}
fn default_hidden_units() -> usize {
    32
}
fn default_input_dim() -> usize {
    64
}
fn default_batch_size() -> usize {
    32
}
fn default_replay_capacity() -> usize {
    4000
}
fn default_target_sync_steps() -> usize {
    40
}
fn default_epsilon() -> f64 {
    1.0
}
fn default_min_epsilon() -> f64 {
    0.05
}
fn default_epsilon_decay() -> f64 {
    0.99
}
fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DqnConfig {
    #[serde(default = "default_actions")]
    pub actions: Vec<String>,
    #[serde(default = "default_lr", alias = "learningRate", alias = "alpha")]
    pub learning_rate: f64,
    #[serde(default = "default_gamma")]
    pub gamma: f64,
    #[serde(default = "default_hidden_units", alias = "hiddenUnits")]
    pub hidden_units: usize,
    #[serde(default = "default_input_dim", alias = "inputDim")]
    pub input_dim: usize,
    #[serde(default = "default_batch_size", alias = "batchSize")]
    pub batch_size: usize,
    #[serde(default = "default_replay_capacity", alias = "replayCapacity")]
    pub replay_capacity: usize,
    #[serde(default = "default_target_sync_steps", alias = "targetSyncSteps")]
    pub target_sync_steps: usize,
    #[serde(default = "default_epsilon")]
    pub epsilon: f64,
    #[serde(default = "default_min_epsilon", alias = "minEpsilon")]
    pub min_epsilon: f64,
    #[serde(default = "default_epsilon_decay", alias = "epsilonDecay")]
    pub epsilon_decay: f64,
    #[serde(default = "default_true", alias = "epsilonEnabled")]
    pub epsilon_enabled: bool,
    #[serde(default = "default_true", alias = "dropDeadFrame")]
    pub drop_dead_frame: bool,
    #[serde(default)]
    pub seed: Option<u64>,
}

impl Default for DqnConfig {
    fn default() -> Self {
        Self {
            actions: default_actions(),
            learning_rate: default_lr(),
            gamma: default_gamma(),
            hidden_units: default_hidden_units(),
            input_dim: default_input_dim(),
            batch_size: default_batch_size(),
            replay_capacity: default_replay_capacity(),
            target_sync_steps: default_target_sync_steps(),
            epsilon: default_epsilon(),
            min_epsilon: default_min_epsilon(),
            epsilon_decay: default_epsilon_decay(),
            epsilon_enabled: true,
            drop_dead_frame: true,
            seed: None,
        }
    }
}

pub fn dqn_params_schema() -> Vec<ParamDescriptor> {
    vec![
        ParamDescriptor { key: "learningRate", kind: ParamKind::Number, label: "Learning Rate" },
        ParamDescriptor { key: "gamma", kind: ParamKind::Number, label: "Discount Factor (γ)" },
        ParamDescriptor { key: "hiddenUnits", kind: ParamKind::Number, label: "Hidden Units" },
        ParamDescriptor { key: "batchSize", kind: ParamKind::Number, label: "Batch Size" },
        ParamDescriptor { key: "replayCapacity", kind: ParamKind::Number, label: "Replay Buffer" },
        ParamDescriptor { key: "targetSyncSteps", kind: ParamKind::Number, label: "Target Sync Steps" },
        ParamDescriptor { key: "epsilon", kind: ParamKind::Number, label: "Epsilon (ε)" },
        ParamDescriptor { key: "minEpsilon", kind: ParamKind::Number, label: "Min Epsilon" },
        ParamDescriptor { key: "epsilonDecay", kind: ParamKind::Number, label: "Epsilon Decay" },
        ParamDescriptor { key: "epsilonEnabled", kind: ParamKind::Bool, label: "Epsilon Exploration" },
        ParamDescriptor { key: "dropDeadFrame", kind: ParamKind::Bool, label: "Drop Dead Frame" },
        ParamDescriptor { key: "actions", kind: ParamKind::StringList, label: "Actions" },
    ]
}

pub fn is_valid_action_list(v: &ParamValue) -> Option<Vec<String>> {
    match v {
        ParamValue::StringList(list) if !list.is_empty() => Some(list.clone()),
        _ => None,
    }
}

pub fn param_not_found(key: &str) -> Result<(), String> {
    Err(format!("Invalid DQN param or type for '{key}'"))
}
