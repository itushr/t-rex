use crate::reward::policy::RewardPolicy;
use std::collections::HashSet;

/// Tracks step, pending (RL consumable), and episode cumulative rewards.
#[derive(Debug, Default, Clone)]
pub struct RewardTracker {
    pub policy: RewardPolicy,
    step_acc: f64,
    pub last_reward: f64,
    pub pending_reward: f64,
    pub total_reward: f64,
}

impl RewardTracker {
    pub fn set_policy_json(&mut self, json: &str) -> Result<(), String> {
        self.set_policy_json_validated(json, None)
    }

    pub fn set_policy_json_validated(
        &mut self,
        json: &str,
        allowed: Option<&HashSet<String>>,
    ) -> Result<(), String> {
        let policy = RewardPolicy::from_json(json)?;
        if let Some(scope) = allowed {
            policy.validate_vars(scope)?;
        }
        self.policy = policy;
        Ok(())
    }

    pub fn add(&mut self, delta: f64) {
        if delta != 0.0 && delta.is_finite() {
            self.step_acc += delta;
            self.pending_reward += delta;
            self.total_reward += delta;
        }
    }

    pub fn finish_step(&mut self) {
        self.last_reward = self.step_acc;
        self.step_acc = 0.0;
    }

    pub fn consume(&mut self) -> f64 {
        let val = self.pending_reward;
        self.pending_reward = 0.0;
        val
    }

    pub fn reset(&mut self) {
        self.step_acc = 0.0;
        self.last_reward = 0.0;
        self.pending_reward = 0.0;
        self.total_reward = 0.0;
    }
}
