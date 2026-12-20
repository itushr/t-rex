use serde::{Deserialize, Serialize};

/// Single environment transition recorded for RL updates.
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Transition {
    pub state: String,
    pub action: String,
    pub reward: f64,
    #[serde(alias = "nextState")]
    pub next_state: String,
    #[serde(default, alias = "nextValidActions")]
    pub next_valid_actions: Vec<String>,
    #[serde(default)]
    pub done: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum ParamValue {
    Bool(bool),
    Number(f64),
    Text(String),
    StringList(Vec<String>),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ParamKind {
    Bool,
    Number,
    Text,
    StringList,
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct ParamDescriptor {
    pub key: &'static str,
    pub kind: ParamKind,
    pub label: &'static str,
}

/// Epsilon-greedy exploration schedule shared across RL agents.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExplorationConfig {
    pub initial_epsilon: f64,
    pub epsilon: f64,
    pub min_epsilon: f64,
    pub epsilon_decay: f64,
    pub enabled: bool,
}

impl ExplorationConfig {
    pub fn new(epsilon: f64, min_epsilon: f64, epsilon_decay: f64, enabled: bool) -> Self {
        let eps = epsilon.clamp(0.0, 1.0);
        Self {
            initial_epsilon: eps,
            epsilon: eps,
            min_epsilon: min_epsilon.clamp(0.0, 1.0),
            epsilon_decay: epsilon_decay.clamp(0.0, 1.0),
            enabled,
        }
    }

    pub fn effective_epsilon(&self) -> f64 {
        if self.enabled { self.epsilon } else { 0.0 }
    }

    pub fn decay(&mut self) {
        if self.enabled {
            self.epsilon = (self.epsilon * self.epsilon_decay).max(self.min_epsilon);
        }
    }

    pub fn reset(&mut self) {
        self.epsilon = self.initial_epsilon;
    }
}
