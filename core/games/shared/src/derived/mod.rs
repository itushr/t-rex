pub mod ast;
pub mod eval;
pub mod lexer;
pub mod parser;
pub mod pipeline;
pub mod spec;

#[cfg(test)]
mod tests;

use crate::observations::{ObservationMap, ObservationValue};
use ast::Value;
use pipeline::DerivedPipeline;
use std::collections::HashMap;

pub fn obs_to_env(obs: &ObservationMap) -> HashMap<String, Value> {
    let mut env = HashMap::with_capacity(obs.entries.len() + 16);
    for entry in &obs.entries {
        let v = match &entry.value {
            ObservationValue::Number(n) => Value::Number(*n),
            ObservationValue::Bool(b) => Value::Bool(*b),
            ObservationValue::Text(s) => Value::Text(s.clone()),
        };
        env.insert(entry.key.to_string(), v);
    }
    env
}

/// Holds compiled shared variables, imitation features, and RL state derivation pipelines.
#[derive(Debug, Default, Clone)]
pub struct DerivedContext {
    pub variables: DerivedPipeline,
    pub features: DerivedPipeline,
    pub state: DerivedPipeline,
}

impl DerivedContext {
    pub fn set_variables_json(&mut self, json: &str) -> Result<(), String> {
        self.variables = DerivedPipeline::from_json(json)?;
        Ok(())
    }

    pub fn set_features_json(&mut self, json: &str) -> Result<(), String> {
        self.features = DerivedPipeline::from_json(json)?;
        Ok(())
    }

    pub fn set_state_json(&mut self, json: &str) -> Result<(), String> {
        self.state = DerivedPipeline::from_json(json)?;
        Ok(())
    }

    pub fn eval_variables(&self, obs: &ObservationMap) -> Vec<(String, Value)> {
        let mut env = obs_to_env(obs);
        self.variables.eval(&mut env)
    }

    pub fn eval_variable_vector(&self, obs: &ObservationMap) -> Vec<f32> {
        let mut env = obs_to_env(obs);
        self.variables.eval_vector(&mut env)
    }

    pub fn eval_features(&self, obs: &ObservationMap) -> Vec<(String, Value)> {
        let mut env = obs_to_env(obs);
        let _ = self.variables.eval(&mut env);
        self.features.eval(&mut env)
    }

    pub fn eval_feature_vector(&self, obs: &ObservationMap) -> Vec<f32> {
        let mut env = obs_to_env(obs);
        let _ = self.variables.eval(&mut env);
        self.features.eval_vector(&mut env)
    }

    pub fn eval_state(&self, obs: &ObservationMap) -> Vec<(String, Value)> {
        let mut env = obs_to_env(obs);
        let _ = self.variables.eval(&mut env);
        let _ = self.features.eval(&mut env);
        self.state.eval(&mut env)
    }

    pub fn eval_state_vector(&self, obs: &ObservationMap) -> Vec<f32> {
        let mut env = obs_to_env(obs);
        let _ = self.variables.eval(&mut env);
        let _ = self.features.eval(&mut env);
        self.state.eval_vector(&mut env)
    }

    pub fn eval_state_key(&self, obs: &ObservationMap) -> String {
        let mut env = obs_to_env(obs);
        let _ = self.variables.eval(&mut env);
        let _ = self.features.eval(&mut env);
        self.state.eval_key(&mut env)
    }

    /// Builds a unified environment containing raw observations, shared variables, features, and state.
    pub fn build_env(&self, obs: &ObservationMap) -> HashMap<String, Value> {
        let mut env = obs_to_env(obs);
        let _ = self.variables.eval(&mut env);
        let _ = self.features.eval(&mut env);
        let _ = self.state.eval(&mut env);
        env
    }
}
