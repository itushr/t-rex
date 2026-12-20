use crate::types::{ParamDescriptor, ParamValue, Transition};
use serde_json::Value;

/// Core trait every reinforcement-learning algorithm exposes to `rl-shared` (native & WASM).
pub trait RlAgent {
    /// Canonical model identifier (e.g. `"q_learning"`, `"dqn"`).
    fn id(&self) -> &'static str;

    /// Action space currently configured for this agent.
    fn actions(&self) -> &[String];

    /// Replaces the agent's allowed action space.
    fn set_actions(&mut self, actions: Vec<String>);

    /// Returns the greedy best action for `state` restricted to `valid_actions` (if non-empty).
    fn predict(&mut self, state: &str, valid_actions: &[String]) -> String;

    /// Selects an action using the agent's exploration policy (e.g. epsilon-greedy).
    fn select_action(&mut self, state: &str, valid_actions: &[String]) -> String;

    /// Returns the greedy action computed during the most recent `select_action` call.
    fn last_predicted_action(&self) -> Option<&str>;

    /// Records a single transition and applies any ready temporal-difference updates.
    fn record_step(&mut self, transition: Transition);

    /// Flushes remaining episode transitions with `terminal_reward` and advances episode schedule.
    fn end_episode(&mut self, terminal_reward: f64);

    /// Returns descriptors for all configurable hyperparameters.
    fn params_schema(&self) -> Vec<ParamDescriptor>;

    /// Reads a hyperparameter by key.
    fn get_param(&self, key: &str) -> Option<ParamValue>;

    /// Updates a hyperparameter by key.
    fn set_param(&mut self, key: &str, value: ParamValue) -> Result<(), String>;

    /// Returns visualizer/telemetry inspection snapshot as JSON.
    fn inspect_json(&self) -> Value;

    /// Serializes learned policy weights / Q-table as JSON.
    fn export_policy_json(&self) -> Value;

    /// Imports a previously exported JSON policy into the agent.
    fn import_policy_json(&mut self, json: &str) -> Result<(), String>;

    /// Clears all learned state and resets exploration schedule.
    fn reset(&mut self);
}
