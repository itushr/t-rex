use crate::config::{QConfig, q_params_schema};
use crate::params::{get_q_param, set_q_param};
use crate::table::QTable;
use rl_shared::{ExplorationConfig, NStepBuffer, ParamDescriptor, ParamValue, RlAgent, RlRng, Transition};
use serde_json::Value;

/// Tabular Q-Learning agent with N-step returns and epsilon-greedy exploration.
pub struct QLearningAgent {
    pub config: QConfig,
    pub exploration: ExplorationConfig,
    pub table: QTable,
    pub buffer: NStepBuffer,
    pub rng: RlRng,
    last_pending: Option<(String, String)>,
    last_predicted: Option<String>,
}

impl QLearningAgent {
    pub fn new(config: QConfig) -> Self {
        let exploration = ExplorationConfig::new(
            config.epsilon, config.min_epsilon, config.epsilon_decay, config.epsilon_enabled,
        );
        let buffer = NStepBuffer::new(config.n_step, config.gamma);
        let rng = config.seed.map(RlRng::from_seed).unwrap_or_else(RlRng::from_entropy);
        Self { config, exploration, table: QTable::default(), buffer, rng, last_pending: None, last_predicted: None }
    }

    fn apply_target(&mut self, state: &str, action: &str, target: f64) -> f64 {
        self.table.update_q(state, &self.config.actions, action, self.config.alpha, target)
    }

    pub fn update_direct(
        &mut self, state: &str, action: &str, reward: f64, next_state: &str, done: bool, next_valid: &[String],
    ) -> f64 {
        let next_q = if done { 0.0 } else { self.table.max_q(next_state, &self.config.actions, next_valid) };
        self.apply_target(state, action, reward + self.config.gamma * next_q)
    }
}

impl RlAgent for QLearningAgent {
    fn id(&self) -> &'static str { "q_learning" }
    fn actions(&self) -> &[String] { &self.config.actions }
    fn set_actions(&mut self, actions: Vec<String>) { if !actions.is_empty() { self.config.actions = actions; } }
    fn predict(&mut self, state: &str, valid: &[String]) -> String { self.table.predict(state, &self.config.actions, valid) }

    fn select_action(&mut self, state: &str, valid: &[String]) -> String {
        let greedy = self.table.predict(state, &self.config.actions, valid);
        self.last_predicted = Some(greedy.clone());
        let allowed = if valid.is_empty() { &self.config.actions[..] } else { valid };
        let chosen = if self.exploration.enabled && self.rng.next_f64() < self.exploration.epsilon {
            allowed.get(self.rng.choose_index(allowed.len())).cloned().unwrap_or(greedy)
        } else {
            greedy
        };
        self.last_pending = Some((state.to_string(), chosen.clone()));
        chosen
    }

    fn last_predicted_action(&self) -> Option<&str> { self.last_predicted.as_deref() }

    fn record_step(&mut self, t: Transition) {
        self.last_pending = None;
        let (done, next_state, next_valid) = (t.done, t.next_state.clone(), t.next_valid_actions.clone());
        if let Some(popped) = self.buffer.add(t) {
            let max_next = if done { 0.0 } else { self.table.max_q(&next_state, &self.config.actions, &next_valid) };
            let target = self.buffer.compute_return(&popped, max_next);
            self.apply_target(&popped.state, &popped.action, target);
        }
    }

    fn end_episode(&mut self, terminal_reward: f64) {
        if !self.config.drop_dead_frame
            && let Some((state, action)) = self.last_pending.take()
            && let Some(popped) = self.buffer.add(Transition {
                state: state.clone(), action, reward: terminal_reward,
                next_state: state, next_valid_actions: Vec::new(), done: true,
            })
        {
            let target = self.buffer.compute_return(&popped, 0.0);
            self.apply_target(&popped.state, &popped.action, target);
        }
        self.last_pending = None;
        for (s, a, target) in self.buffer.flush_terminal(terminal_reward, self.config.drop_dead_frame) {
            self.apply_target(&s, &a, target);
        }
        self.exploration.decay();
    }

    fn params_schema(&self) -> Vec<ParamDescriptor> { q_params_schema() }
    fn get_param(&self, key: &str) -> Option<ParamValue> { get_q_param(self, key) }
    fn set_param(&mut self, key: &str, v: ParamValue) -> Result<(), String> { set_q_param(self, key, v) }
    fn inspect_json(&self) -> Value { self.table.inspect_json(&self.config.actions, self.exploration.effective_epsilon()) }
    fn export_policy_json(&self) -> Value { self.table.to_raw_json(&self.config.actions) }
    fn import_policy_json(&mut self, json: &str) -> Result<(), String> { self.table.from_raw_json(json) }
    fn reset(&mut self) {
        self.last_pending = None; self.last_predicted = None;
        self.buffer.clear(); self.table.clear(); self.exploration.reset();
    }
}
