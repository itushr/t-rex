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
use std::collections::{HashMap, HashSet};

pub fn obs_to_env(obs: &ObservationMap) -> HashMap<String, Value> {
    obs_to_env_filtered(obs, None)
}

fn obs_to_env_filtered(
    obs: &ObservationMap,
    allowed: Option<&HashSet<String>>,
) -> HashMap<String, Value> {
    let mut env = HashMap::with_capacity(obs.entries.len() + 16);
    for entry in &obs.entries {
        if let Some(allow_set) = allowed {
            if !allow_set.contains(entry.key) {
                continue;
            }
        }
        let v = match &entry.value {
            ObservationValue::Number(n) => Value::Number(*n),
            ObservationValue::Bool(b) => Value::Bool(*b),
            ObservationValue::Text(s) => Value::Text(s.clone()),
        };
        env.insert(entry.key.to_string(), v);
    }
    env
}

/// Holds compiled shared variables, imitation features, RL state derivation pipelines,
/// and an optional `allowed_observations` allowlist banning disallowed raw observations.
#[derive(Debug, Default, Clone)]
pub struct DerivedContext {
    pub allowed_observations: Option<HashSet<String>>,
    pub variables: DerivedPipeline,
    pub features: DerivedPipeline,
    pub state: DerivedPipeline,
}

impl DerivedContext {
    pub fn set_allowed_observations(&mut self, keys: Option<Vec<String>>) {
        self.allowed_observations = keys.map(|list| list.into_iter().collect());
    }

    pub fn set_allowed_observations_json(&mut self, json: &str) -> Result<(), String> {
        let raw: serde_json::Value = serde_json::from_str(json)
            .map_err(|e| format!("Invalid allowedObservations JSON: {e}"))?;
        match raw {
            serde_json::Value::Null => {
                self.allowed_observations = None;
                Ok(())
            }
            serde_json::Value::Array(arr) => {
                let mut set = HashSet::with_capacity(arr.len());
                for item in arr {
                    let s = item
                        .as_str()
                        .ok_or_else(|| "allowedObservations entries must be strings".to_string())?;
                    let trimmed = s.trim();
                    if !trimmed.is_empty() {
                        set.insert(trimmed.to_string());
                    }
                }
                self.allowed_observations = Some(set);
                Ok(())
            }
            _ => Err("allowedObservations must be a JSON string array or null".into()),
        }
    }

    pub fn allowed_observations_list(&self) -> Option<Vec<String>> {
        self.allowed_observations.as_ref().map(|set| {
            let mut out: Vec<String> = set.iter().cloned().collect();
            out.sort();
            out
        })
    }

    pub fn set_variables_json(&mut self, json: &str) -> Result<(), String> {
        let pipeline = DerivedPipeline::from_json(json)?;
        if let Some(ref allowed) = self.allowed_observations {
            pipeline.validate_vars(allowed, "variable")?;
        }
        self.variables = pipeline;
        Ok(())
    }

    pub fn set_features_json(&mut self, json: &str) -> Result<(), String> {
        let pipeline = DerivedPipeline::from_json(json)?;
        if let Some(ref allowed) = self.allowed_observations {
            let mut scope = allowed.clone();
            for k in self.variables.keys() {
                scope.insert(k.to_string());
            }
            pipeline.validate_vars(&scope, "feature")?;
        }
        self.features = pipeline;
        Ok(())
    }

    pub fn set_state_json(&mut self, json: &str) -> Result<(), String> {
        let pipeline = DerivedPipeline::from_json(json)?;
        if let Some(ref allowed) = self.allowed_observations {
            let mut scope = allowed.clone();
            for k in self.variables.keys() {
                scope.insert(k.to_string());
            }
            for k in self.features.keys() {
                scope.insert(k.to_string());
            }
            pipeline.validate_vars(&scope, "state")?;
        }
        self.state = pipeline;
        Ok(())
    }

    /// Returns the full set of identifiers allowed in reward expressions when
    /// `allowed_observations` is configured (`None` means unrestricted).
    pub fn reward_allowed_vars(&self) -> Option<HashSet<String>> {
        let allowed = self.allowed_observations.as_ref()?;
        let mut scope = allowed.clone();
        for k in self.variables.keys() {
            scope.insert(k.to_string());
        }
        for k in self.features.keys() {
            scope.insert(k.to_string());
        }
        for k in self.state.keys() {
            scope.insert(k.to_string());
        }
        Some(scope)
    }

    pub fn eval_variables(&self, obs: &ObservationMap) -> Vec<(String, Value)> {
        let mut env = obs_to_env_filtered(obs, self.allowed_observations.as_ref());
        self.variables.eval(&mut env)
    }

    pub fn eval_variable_vector(&self, obs: &ObservationMap) -> Vec<f32> {
        let mut env = obs_to_env_filtered(obs, self.allowed_observations.as_ref());
        self.variables.eval_vector(&mut env)
    }

    pub fn eval_features(&self, obs: &ObservationMap) -> Vec<(String, Value)> {
        let mut env = obs_to_env_filtered(obs, self.allowed_observations.as_ref());
        let _ = self.variables.eval(&mut env);
        self.features.eval(&mut env)
    }

    pub fn eval_feature_vector(&self, obs: &ObservationMap) -> Vec<f32> {
        let mut env = obs_to_env_filtered(obs, self.allowed_observations.as_ref());
        let _ = self.variables.eval(&mut env);
        self.features.eval_vector(&mut env)
    }

    pub fn eval_state(&self, obs: &ObservationMap) -> Vec<(String, Value)> {
        let mut env = obs_to_env_filtered(obs, self.allowed_observations.as_ref());
        let _ = self.variables.eval(&mut env);
        let _ = self.features.eval(&mut env);
        self.state.eval(&mut env)
    }

    pub fn eval_state_vector(&self, obs: &ObservationMap) -> Vec<f32> {
        let mut env = obs_to_env_filtered(obs, self.allowed_observations.as_ref());
        let _ = self.variables.eval(&mut env);
        let _ = self.features.eval(&mut env);
        self.state.eval_vector(&mut env)
    }

    pub fn eval_state_key(&self, obs: &ObservationMap) -> String {
        let mut env = obs_to_env_filtered(obs, self.allowed_observations.as_ref());
        let _ = self.variables.eval(&mut env);
        let _ = self.features.eval(&mut env);
        self.state.eval_key(&mut env)
    }

    /// Builds a unified environment containing allowed observations, shared variables, features, and state.
    pub fn build_env(&self, obs: &ObservationMap) -> HashMap<String, Value> {
        let mut env = obs_to_env_filtered(obs, self.allowed_observations.as_ref());
        let _ = self.variables.eval(&mut env);
        let _ = self.features.eval(&mut env);
        let _ = self.state.eval(&mut env);
        env
    }
}
