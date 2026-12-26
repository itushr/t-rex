use crate::config::{DqnConfig, dqn_params_schema};
use crate::network::{DenseLayerWeights, MlpNetwork};
use crate::params::{get_dqn_param, set_dqn_param};
use crate::replay::{ReplayBuffer, ReplayItem};
use crate::state_encoder::DqnStateEncoder;
use rl_shared::{ExplorationConfig, ParamDescriptor, ParamValue, RlAgent, RlRng, Transition, round4};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::collections::{HashMap, HashSet, VecDeque};

const MAX_VISITED_STATES: usize = 256;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SerializedDqnPolicy {
    #[serde(default = "default_format")]
    pub format: String,
    #[serde(default = "default_version")]
    pub version: u32,
    pub actions: Vec<String>,
    pub input_dim: usize,
    pub layer_shape: Vec<usize>,
    pub state_encoder: DqnStateEncoder,
    pub layers: Vec<DenseLayerWeights>,
}

fn default_format() -> String {
    "dqn_weights".into()
}

fn default_version() -> u32 {
    1
}

/// Deep Q-Network (Double-DQN) agent with experience replay, target network sync,
/// and deterministic state encoding for exact ONNX inference parity.
pub struct DqnAgent {
    pub config: DqnConfig,
    pub exploration: ExplorationConfig,
    pub encoder: DqnStateEncoder,
    pub online: MlpNetwork,
    pub target: MlpNetwork,
    pub replay: ReplayBuffer,
    pub rng: RlRng,
    pub train_steps: usize,
    pub last_loss: f64,
    last_pending: Option<(String, String)>,
    last_predicted: Option<String>,
    visited_order: VecDeque<String>,
    visited_set: HashSet<String>,
}

impl DqnAgent {
    pub fn new(config: DqnConfig) -> Self {
        let exploration = ExplorationConfig::new(
            config.epsilon,
            config.min_epsilon,
            config.epsilon_decay,
            config.epsilon_enabled,
        );
        let mut rng = config
            .seed
            .map(RlRng::from_seed)
            .unwrap_or_else(RlRng::from_entropy);
        let encoder = DqnStateEncoder::new(config.input_dim);
        let online = MlpNetwork::new(
            encoder.input_dim,
            config.hidden_units,
            config.actions.len().max(1),
            &mut rng,
        );
        let target = online.clone();
        let replay = ReplayBuffer::new(config.replay_capacity);
        Self {
            config,
            exploration,
            encoder,
            online,
            target,
            replay,
            rng,
            train_steps: 0,
            last_loss: 0.0,
            last_pending: None,
            last_predicted: None,
            visited_order: VecDeque::new(),
            visited_set: HashSet::new(),
        }
    }

    pub fn rebuild_networks(&mut self) {
        self.online = MlpNetwork::new(
            self.encoder.input_dim,
            self.config.hidden_units,
            self.config.actions.len().max(1),
            &mut self.rng,
        );
        self.target = self.online.clone();
        self.replay.clear();
        self.train_steps = 0;
        self.last_loss = 0.0;
    }

    fn track_visited(&mut self, state: &str) {
        if self.visited_set.contains(state) {
            return;
        }
        if self.visited_order.len() >= MAX_VISITED_STATES {
            if let Some(old) = self.visited_order.pop_front() {
                self.visited_set.remove(&old);
            }
        }
        self.visited_set.insert(state.to_string());
        self.visited_order.push_back(state.to_string());
    }

    fn action_index(&self, action: &str) -> Option<usize> {
        self.config.actions.iter().position(|a| a == action)
    }

    fn valid_mask(&self, valid: &[String]) -> Vec<bool> {
        if valid.is_empty() {
            return vec![true; self.config.actions.len()];
        }
        self.config
            .actions
            .iter()
            .map(|a| valid.iter().any(|v| v == a))
            .collect()
    }

    fn best_action_from_q(&self, q_vals: &[f32], valid: &[String]) -> String {
        let allowed: Vec<usize> = if valid.is_empty() {
            (0..self.config.actions.len()).collect()
        } else {
            let mut idxs: Vec<usize> = valid
                .iter()
                .filter_map(|v| self.action_index(v))
                .collect();
            if idxs.is_empty() {
                (0..self.config.actions.len()).collect()
            } else {
                idxs.sort_unstable();
                idxs.dedup();
                idxs
            }
        };

        let mut best_i = allowed[0];
        let mut best_q = f32::NEG_INFINITY;
        for i in allowed {
            let q = q_vals.get(i).copied().unwrap_or(0.0);
            if q > best_q {
                best_q = q;
                best_i = i;
            }
        }
        self.config.actions[best_i].clone()
    }

    fn train_step(&mut self) {
        if self.replay.len() < self.config.batch_size {
            return;
        }
        let idxs = self.replay.sample_indices(self.config.batch_size, &mut self.rng);
        let gamma = self.config.gamma as f32;

        // Compute Double-DQN targets for sampled mini-batch.
        let mut batch_states: Vec<Vec<f32>> = Vec::with_capacity(idxs.len());
        let mut batch_actions: Vec<usize> = Vec::with_capacity(idxs.len());
        let mut batch_targets: Vec<f32> = Vec::with_capacity(idxs.len());

        for idx in idxs {
            let Some(item) = self.replay.get(idx) else {
                continue;
            };
            let target_q = if item.done {
                item.reward
            } else {
                let next_online = self.online.forward(&item.next_state);
                let next_target = self.target.forward(&item.next_state);
                let mut best_next_a = 0usize;
                let mut best_next_val = f32::NEG_INFINITY;
                for (a_i, &q_on) in next_online.iter().enumerate() {
                    let allowed = item.next_valid_mask.get(a_i).copied().unwrap_or(true);
                    if allowed && q_on > best_next_val {
                        best_next_val = q_on;
                        best_next_a = a_i;
                    }
                }
                let bootstrap = if best_next_val.is_finite() {
                    next_target.get(best_next_a).copied().unwrap_or(0.0)
                } else {
                    0.0
                };
                item.reward + gamma * bootstrap
            };
            batch_states.push(item.state.clone());
            batch_actions.push(item.action_idx);
            batch_targets.push(target_q);
        }

        let refs: Vec<(&[f32], usize, f32)> = batch_states
            .iter()
            .zip(batch_actions.iter())
            .zip(batch_targets.iter())
            .map(|((s, &a), &t)| (s.as_slice(), a, t))
            .collect();

        let loss = self.online.train_batch(&refs, self.config.learning_rate as f32);
        self.last_loss = round4(loss as f64);
        self.train_steps += 1;

        if self.config.target_sync_steps > 0
            && self.train_steps % self.config.target_sync_steps == 0
        {
            self.target.copy_from(&self.online);
        }
    }
}

impl RlAgent for DqnAgent {
    fn id(&self) -> &'static str {
        "dqn"
    }

    fn actions(&self) -> &[String] {
        &self.config.actions
    }

    fn set_actions(&mut self, actions: Vec<String>) {
        if !actions.is_empty() && actions != self.config.actions {
            self.config.actions = actions;
            self.rebuild_networks();
        }
    }

    fn predict(&mut self, state: &str, valid: &[String]) -> String {
        let vec = self.encoder.encode_readonly(state);
        let q = self.online.forward(&vec);
        self.best_action_from_q(&q, valid)
    }

    fn select_action(&mut self, state: &str, valid: &[String]) -> String {
        self.track_visited(state);
        let vec = self.encoder.encode_mut(state);
        let q = self.online.forward(&vec);
        let greedy = self.best_action_from_q(&q, valid);
        self.last_predicted = Some(greedy.clone());

        let allowed = if valid.is_empty() {
            &self.config.actions[..]
        } else {
            valid
        };

        let chosen = if self.exploration.enabled && self.rng.next_f64() < self.exploration.epsilon {
            allowed
                .get(self.rng.choose_index(allowed.len()))
                .cloned()
                .unwrap_or(greedy)
        } else {
            greedy
        };
        self.last_pending = Some((state.to_string(), chosen.clone()));
        chosen
    }

    fn last_predicted_action(&self) -> Option<&str> {
        self.last_predicted.as_deref()
    }

    fn record_step(&mut self, t: Transition) {
        self.last_pending = None;
        let Some(action_idx) = self.action_index(&t.action) else {
            return;
        };
        self.track_visited(&t.state);
        let s_vec = self.encoder.encode_mut(&t.state);
        let ns_vec = self.encoder.encode_mut(&t.next_state);
        let next_valid_mask = self.valid_mask(&t.next_valid_actions);
        self.replay.push(ReplayItem {
            state: s_vec,
            action_idx,
            reward: t.reward as f32,
            next_state: ns_vec,
            next_valid_mask,
            done: t.done,
        });
        self.train_step();
    }

    fn end_episode(&mut self, terminal_reward: f64) {
        if !self.config.drop_dead_frame
            && let Some((state, action)) = self.last_pending.take()
            && let Some(action_idx) = self.action_index(&action)
        {
            let s_vec = self.encoder.encode_mut(&state);
            let next_valid_mask = vec![false; self.config.actions.len()];
            self.replay.push(ReplayItem {
                state: s_vec.clone(),
                action_idx,
                reward: terminal_reward as f32,
                next_state: s_vec,
                next_valid_mask,
                done: true,
            });
            self.train_step();
        }
        self.last_pending = None;
        self.exploration.decay();
    }

    fn params_schema(&self) -> Vec<ParamDescriptor> {
        dqn_params_schema()
    }

    fn get_param(&self, key: &str) -> Option<ParamValue> {
        get_dqn_param(self, key)
    }

    fn set_param(&mut self, key: &str, v: ParamValue) -> Result<(), String> {
        set_dqn_param(self, key, v)
    }

    fn inspect_json(&self) -> Value {
        let mut entries = Vec::with_capacity(self.visited_order.len());
        let mut action_counts: HashMap<String, usize> = HashMap::new();
        let mut sum_max_q = 0.0f64;

        for state in &self.visited_order {
            let vec = self.encoder.encode_readonly(state);
            let q_vals = self.online.forward(&vec);
            let mut best = self.config.actions.first().cloned().unwrap_or_default();
            let mut best_v = f64::NEG_INFINITY;
            let mut row = Map::new();
            for (i, a) in self.config.actions.iter().enumerate() {
                let v = round4(q_vals.get(i).copied().unwrap_or(0.0) as f64);
                row.insert(a.clone(), json!(v));
                if v > best_v {
                    best_v = v;
                    best = a.clone();
                }
            }
            if !best_v.is_finite() {
                best_v = 0.0;
            }
            sum_max_q += best_v;
            *action_counts.entry(best.clone()).or_insert(0) += 1;
            entries.push(json!({
                "stateKey": state,
                "values": row,
                "bestAction": best,
                "bestValue": best_v,
            }));
        }

        let avg = if entries.is_empty() {
            0.0
        } else {
            round4(sum_max_q / entries.len() as f64)
        };
        let eps = self.exploration.effective_epsilon();

        json!({
            "entries": entries,
            "epsilon": eps,
            "summary": {
                "totalStates": entries.len(),
                "averageMaxQ": avg,
                "epsilon": eps,
                "actionCounts": action_counts,
                "replaySize": self.replay.len(),
                "trainSteps": self.train_steps,
                "lastLoss": self.last_loss,
                "layerShape": self.online.layer_shape(),
            }
        })
    }

    fn export_policy_json(&self) -> Value {
        let payload = SerializedDqnPolicy {
            format: "dqn_weights".into(),
            version: 1,
            actions: self.config.actions.clone(),
            input_dim: self.encoder.input_dim,
            layer_shape: self.online.layer_shape(),
            state_encoder: self.encoder.clone(),
            layers: self.online.export_weights(),
        };
        serde_json::to_value(payload).unwrap_or(Value::Null)
    }

    fn import_policy_json(&mut self, json_str: &str) -> Result<(), String> {
        let parsed: SerializedDqnPolicy = serde_json::from_str(json_str)
            .map_err(|e| format!("Invalid DQN policy JSON: {e}"))?;
        if parsed.actions.is_empty() {
            return Err("DQN policy has empty actions".into());
        }
        let net = MlpNetwork::from_layer_weights(&parsed.layers)?;
        if net.output_dim != parsed.actions.len() {
            return Err(format!(
                "DQN policy output_dim {} does not match actions length {}",
                net.output_dim,
                parsed.actions.len()
            ));
        }
        self.config.actions = parsed.actions;
        self.config.input_dim = parsed.input_dim;
        self.config.hidden_units = net.hidden_units;
        self.encoder = parsed.state_encoder;
        self.online = net.clone();
        self.target = net;
        self.replay.clear();
        self.last_pending = None;
        self.last_predicted = None;
        Ok(())
    }

    fn reset(&mut self) {
        self.last_pending = None;
        self.last_predicted = None;
        self.visited_order.clear();
        self.visited_set.clear();
        self.encoder.clear();
        self.exploration.reset();
        self.rebuild_networks();
    }
}
