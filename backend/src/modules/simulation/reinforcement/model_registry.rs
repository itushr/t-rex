use std::collections::HashMap;

use dqn::DqnStateEncoder;
use immitation_shared::{FeatureEncoder, FeatureMap};
use onnx_export_rs::proto::{ModelProto, TensorProto};
use prost::Message;
use serde_json::Value;

pub const MAX_POLICY_BYTES: usize = 16 * 1024 * 1024;
pub const MAX_QTABLE_STATES: usize = 250_000;
pub const MAX_STATE_KEY_LEN: usize = 512;
pub const MAX_ACTIONS: usize = 32;
pub const MAX_ACTION_LEN: usize = 64;
const MAX_ONNX_NODES: usize = 500_000;
const MAX_ONNX_LAYERS: usize = 16;
const MAX_ONNX_LAYER_DIM: usize = 1024;
const MAX_TREE_TRAVERSAL_DEPTH: usize = 128;

/// Strictly read-only isolated model interface for headless gameplay simulation.
pub trait IsolatedRlModel: Send {
    fn uses_features(&self) -> bool {
        false
    }

    fn predict(
        &self,
        state_key: &str,
        features: Option<&FeatureMap>,
        valid_actions: &[String],
    ) -> String;
}

/// Immutable, validated tabular Q-Learning policy.
pub struct IsolatedQLearningModel {
    actions: Vec<String>,
    rows: HashMap<String, HashMap<String, f64>>,
}

impl IsolatedQLearningModel {
    pub fn from_policy_bytes(actions: Vec<String>, bytes: &[u8]) -> Result<Self, String> {
        if bytes.len() > MAX_POLICY_BYTES {
            return Err("Model policy exceeds maximum allowed size".into());
        }
        let raw_str = std::str::from_utf8(bytes)
            .map_err(|_| "Model policy payload is not valid UTF-8".to_string())?;
        let parsed: Value = serde_json::from_str(raw_str)
            .map_err(|e| format!("Invalid Q-table policy JSON: {e}"))?;
        let obj = parsed
            .as_object()
            .ok_or_else(|| "Q-table policy must be a JSON object".to_string())?;

        if obj.len() > MAX_QTABLE_STATES {
            return Err("Q-table exceeds maximum allowed state count".into());
        }

        let mut rows = HashMap::with_capacity(obj.len());
        for (state_key, action_map_val) in obj {
            if state_key.len() > MAX_STATE_KEY_LEN {
                return Err("Q-table state key exceeds maximum allowed length".into());
            }
            let action_map = action_map_val
                .as_object()
                .ok_or_else(|| "Q-table row must be a JSON object".to_string())?;
            if action_map.len() > MAX_ACTIONS {
                return Err("Q-table row exceeds maximum allowed action count".into());
            }

            let mut row = HashMap::with_capacity(action_map.len());
            for (act_key, q_val) in action_map {
                if act_key.len() > MAX_ACTION_LEN {
                    return Err("Q-table action key exceeds maximum allowed length".into());
                }
                let q = q_val
                    .as_f64()
                    .filter(|v| v.is_finite())
                    .ok_or_else(|| "Q-table contains non-numeric or non-finite value".to_string())?;
                row.insert(act_key.clone(), q);
            }
            rows.insert(state_key.clone(), row);
        }

        Ok(Self { actions, rows })
    }
}

impl IsolatedRlModel for IsolatedQLearningModel {
    fn predict(
        &self,
        state: &str,
        _features: Option<&FeatureMap>,
        valid_actions: &[String],
    ) -> String {
        let allowed = if valid_actions.is_empty() {
            &self.actions[..]
        } else {
            valid_actions
        };
        let Some(first) = allowed.first() else {
            return String::new();
        };
        let Some(vals) = self.rows.get(state) else {
            return first.clone();
        };

        let mut best = first.as_str();
        let mut max_v = f64::NEG_INFINITY;
        for a in allowed {
            let v = vals.get(a.as_str()).copied().unwrap_or(0.0);
            if v > max_v {
                max_v = v;
                best = a.as_str();
            }
        }
        best.to_string()
    }
}

struct OnnxGemmLayer {
    in_dim: usize,
    out_dim: usize,
    trans_b: bool,
    relu: bool,
    weights: Vec<f32>,
    bias: Vec<f32>,
}

/// Immutable, validated ONNX DQN MLP model evaluated directly from ONNX `ModelProto`.
pub struct IsolatedOnnxDqnModel {
    actions: Vec<String>,
    encoder: DqnStateEncoder,
    layers: Vec<OnnxGemmLayer>,
}

impl IsolatedOnnxDqnModel {
    pub fn from_onnx(config: &Value, actions: Vec<String>, bytes: &[u8]) -> Result<Self, String> {
        if bytes.len() > MAX_POLICY_BYTES {
            return Err("ONNX model artifact exceeds maximum allowed size".into());
        }
        let classes = resolve_classes(config, &actions);
        if classes.is_empty() {
            return Err("DQN ONNX model has no actions/classes".into());
        }
        let encoder_val = config
            .get("stateEncoder")
            .or_else(|| config.get("state_encoder"))
            .ok_or_else(|| "DQN model config is missing 'stateEncoder'".to_string())?;
        let encoder: DqnStateEncoder = serde_json::from_value(encoder_val.clone())
            .map_err(|e| format!("Invalid DQN stateEncoder in config: {e}"))?;

        let proto = ModelProto::decode(bytes)
            .map_err(|e| format!("Invalid DQN ONNX protobuf: {e}"))?;
        let graph = proto
            .graph
            .ok_or_else(|| "DQN ONNX model is missing graph".to_string())?;

        let init_map: HashMap<&str, &TensorProto> = graph
            .initializer
            .iter()
            .map(|t| (t.name.as_str(), t))
            .collect();

        let mut layers: Vec<OnnxGemmLayer> = Vec::new();
        for node in &graph.node {
            match node.op_type.as_str() {
                "Gemm" => {
                    if layers.len() >= MAX_ONNX_LAYERS {
                        return Err("ONNX MLP exceeds maximum layer count".into());
                    }
                    let w_name = node
                        .input
                        .get(1)
                        .ok_or_else(|| "ONNX Gemm node missing weight input".to_string())?;
                    let b_name = node
                        .input
                        .get(2)
                        .ok_or_else(|| "ONNX Gemm node missing bias input".to_string())?;
                    let w_tensor = init_map
                        .get(w_name.as_str())
                        .ok_or_else(|| format!("ONNX initializer '{w_name}' not found"))?;
                    let b_tensor = init_map
                        .get(b_name.as_str())
                        .ok_or_else(|| format!("ONNX initializer '{b_name}' not found"))?;

                    let trans_b = node
                        .attribute
                        .iter()
                        .find(|a| a.name == "transB")
                        .map(|a| a.i != 0)
                        .unwrap_or(false);

                    let w_data = extract_f32_tensor(w_tensor)?;
                    let b_data = extract_f32_tensor(b_tensor)?;
                    if w_tensor.dims.len() != 2 {
                        return Err("ONNX Gemm weight tensor must be 2D".into());
                    }
                    let d0 = usize::try_from(w_tensor.dims[0]).unwrap_or(0);
                    let d1 = usize::try_from(w_tensor.dims[1]).unwrap_or(0);
                    let (out_dim, in_dim) = if trans_b { (d0, d1) } else { (d1, d0) };

                    if in_dim == 0
                        || out_dim == 0
                        || in_dim > MAX_ONNX_LAYER_DIM
                        || out_dim > MAX_ONNX_LAYER_DIM
                    {
                        return Err("ONNX Gemm layer dimensions out of bounds".into());
                    }
                    if w_data.len() != in_dim * out_dim || b_data.len() != out_dim {
                        return Err("ONNX Gemm tensor data length mismatch".into());
                    }

                    layers.push(OnnxGemmLayer {
                        in_dim,
                        out_dim,
                        trans_b,
                        relu: false,
                        weights: w_data,
                        bias: b_data,
                    });
                }
                "Relu" => {
                    if let Some(last) = layers.last_mut() {
                        last.relu = true;
                    }
                }
                "ArgMax" => {}
                other => {
                    return Err(format!("Unsupported ONNX operator '{other}' in DQN model"));
                }
            }
        }

        if layers.is_empty() {
            return Err("DQN ONNX graph contains no Gemm layers".into());
        }
        if layers[0].in_dim != encoder.input_dim {
            return Err(format!(
                "DQN ONNX input_dim {} does not match stateEncoder input_dim {}",
                layers[0].in_dim, encoder.input_dim
            ));
        }
        for i in 1..layers.len() {
            if layers[i].in_dim != layers[i - 1].out_dim {
                return Err("DQN ONNX layer dimensions are incompatible".into());
            }
        }
        if layers.last().unwrap().out_dim != classes.len() {
            return Err("DQN ONNX output dimension does not match classes length".into());
        }

        Ok(Self {
            actions: classes,
            encoder,
            layers,
        })
    }

    fn forward(&self, input: &[f32]) -> Vec<f32> {
        let mut cur = input.to_vec();
        for layer in &self.layers {
            let mut next = vec![0.0f32; layer.out_dim];
            for o in 0..layer.out_dim {
                let mut sum = layer.bias[o];
                if layer.trans_b {
                    let row = &layer.weights[o * layer.in_dim..(o + 1) * layer.in_dim];
                    for i in 0..layer.in_dim {
                        sum += row[i] * cur[i];
                    }
                } else {
                    for i in 0..layer.in_dim {
                        sum += layer.weights[i * layer.out_dim + o] * cur[i];
                    }
                }
                next[o] = if layer.relu && sum < 0.0 { 0.0 } else { sum };
            }
            cur = next;
        }
        cur
    }
}

impl IsolatedRlModel for IsolatedOnnxDqnModel {
    fn predict(
        &self,
        state_key: &str,
        _features: Option<&FeatureMap>,
        valid_actions: &[String],
    ) -> String {
        let input = self.encoder.encode_readonly(state_key);
        let q_vals = self.forward(&input);
        pick_best_action(&self.actions, &q_vals, valid_actions)
    }
}

#[derive(Clone)]
struct OnnxTreeNode {
    is_leaf: bool,
    feature_id: usize,
    threshold: f32,
    true_child: usize,
    false_child: usize,
    mode_lt: bool,
    leaf_scores: Vec<f32>,
}

/// Immutable, validated ONNX `TreeEnsembleRegressor` model (Decision Tree & Random Forest).
pub struct IsolatedOnnxTreeModel {
    classes: Vec<String>,
    encoder: FeatureEncoder,
    trees: Vec<Vec<OnnxTreeNode>>,
    average: bool,
}

impl IsolatedOnnxTreeModel {
    pub fn from_onnx(config: &Value, actions: Vec<String>, bytes: &[u8]) -> Result<Self, String> {
        if bytes.len() > MAX_POLICY_BYTES {
            return Err("ONNX model artifact exceeds maximum allowed size".into());
        }
        let classes = resolve_classes(config, &actions);
        if classes.is_empty() {
            return Err("Tree ONNX model has no classes".into());
        }
        let encoder_val = config
            .get("encoder")
            .ok_or_else(|| "Imitation model config is missing 'encoder'".to_string())?;
        let encoder: FeatureEncoder = serde_json::from_value(encoder_val.clone())
            .map_err(|e| format!("Invalid imitation FeatureEncoder in config: {e}"))?;

        let proto = ModelProto::decode(bytes)
            .map_err(|e| format!("Invalid tree ONNX protobuf: {e}"))?;
        let graph = proto
            .graph
            .ok_or_else(|| "Tree ONNX model is missing graph".to_string())?;

        let tree_node = graph
            .node
            .iter()
            .find(|n| n.op_type == "TreeEnsembleRegressor")
            .ok_or_else(|| "ONNX graph missing TreeEnsembleRegressor node".to_string())?;

        let attr_ints = |name: &str| -> Result<&[i64], String> {
            tree_node
                .attribute
                .iter()
                .find(|a| a.name == name)
                .map(|a| a.ints.as_slice())
                .ok_or_else(|| format!("TreeEnsembleRegressor missing attribute '{name}'"))
        };
        let attr_floats = |name: &str| -> Result<&[f32], String> {
            tree_node
                .attribute
                .iter()
                .find(|a| a.name == name)
                .map(|a| a.floats.as_slice())
                .ok_or_else(|| format!("TreeEnsembleRegressor missing attribute '{name}'"))
        };
        let attr_strings = |name: &str| -> Result<&[Vec<u8>], String> {
            tree_node
                .attribute
                .iter()
                .find(|a| a.name == name)
                .map(|a| a.strings.as_slice())
                .ok_or_else(|| format!("TreeEnsembleRegressor missing attribute '{name}'"))
        };

        let n_targets = tree_node
            .attribute
            .iter()
            .find(|a| a.name == "n_targets")
            .map(|a| a.i as usize)
            .unwrap_or(classes.len());
        if n_targets != classes.len() {
            return Err(format!(
                "ONNX tree n_targets {n_targets} does not match classes length {}",
                classes.len()
            ));
        }

        let average = tree_node
            .attribute
            .iter()
            .find(|a| a.name == "aggregate_function")
            .map(|a| a.s.as_slice() == b"AVERAGE")
            .unwrap_or(true);

        let nodes_treeids = attr_ints("nodes_treeids")?;
        let nodes_nodeids = attr_ints("nodes_nodeids")?;
        let nodes_featureids = attr_ints("nodes_featureids")?;
        let nodes_values = attr_floats("nodes_values")?;
        let nodes_true = attr_ints("nodes_truenodeids")?;
        let nodes_false = attr_ints("nodes_falsenodeids")?;
        let nodes_modes = attr_strings("nodes_modes")?;

        let total_nodes = nodes_treeids.len();
        if total_nodes == 0 || total_nodes > MAX_ONNX_NODES {
            return Err("ONNX tree node count out of bounds".into());
        }
        if nodes_nodeids.len() != total_nodes
            || nodes_featureids.len() != total_nodes
            || nodes_values.len() != total_nodes
            || nodes_true.len() != total_nodes
            || nodes_false.len() != total_nodes
            || nodes_modes.len() != total_nodes
        {
            return Err("ONNX tree node attribute lengths do not match".into());
        }

        let target_treeids = attr_ints("target_treeids")?;
        let target_nodeids = attr_ints("target_nodeids")?;
        let target_ids = attr_ints("target_ids")?;
        let target_weights = attr_floats("target_weights")?;

        if target_treeids.len() != target_nodeids.len()
            || target_treeids.len() != target_ids.len()
            || target_treeids.len() != target_weights.len()
        {
            return Err("ONNX tree target attribute lengths do not match".into());
        }

        // Group nodes by tree_id (sequential 0..num_trees).
        let max_tree_id = nodes_treeids
            .iter()
            .copied()
            .max()
            .and_then(|v| usize::try_from(v).ok())
            .ok_or_else(|| "Invalid tree_id in ONNX model".to_string())?;
        let mut trees: Vec<Vec<OnnxTreeNode>> = vec![Vec::new(); max_tree_id + 1];

        for i in 0..total_nodes {
            let tid = usize::try_from(nodes_treeids[i])
                .map_err(|_| "Negative tree_id in ONNX model".to_string())?;
            let nid = usize::try_from(nodes_nodeids[i])
                .map_err(|_| "Negative node_id in ONNX model".to_string())?;
            let tree = &mut trees[tid];
            if nid >= tree.len() {
                tree.resize(
                    nid + 1,
                    OnnxTreeNode {
                        is_leaf: true,
                        feature_id: 0,
                        threshold: 0.0,
                        true_child: 0,
                        false_child: 0,
                        mode_lt: false,
                        leaf_scores: vec![0.0; n_targets],
                    },
                );
            }
            let mode = nodes_modes[i].as_slice();
            let is_leaf = mode == b"LEAF";
            let mode_lt = mode == b"BRANCH_LT";
            tree[nid] = OnnxTreeNode {
                is_leaf,
                feature_id: usize::try_from(nodes_featureids[i]).unwrap_or(0),
                threshold: nodes_values[i],
                true_child: usize::try_from(nodes_true[i]).unwrap_or(0),
                false_child: usize::try_from(nodes_false[i]).unwrap_or(0),
                mode_lt,
                leaf_scores: vec![0.0; n_targets],
            };
        }

        for i in 0..target_treeids.len() {
            let tid = usize::try_from(target_treeids[i]).unwrap_or(usize::MAX);
            let nid = usize::try_from(target_nodeids[i]).unwrap_or(usize::MAX);
            let cid = usize::try_from(target_ids[i]).unwrap_or(usize::MAX);
            if let Some(tree) = trees.get_mut(tid) {
                if let Some(node) = tree.get_mut(nid) {
                    if cid < n_targets && target_weights[i].is_finite() {
                        node.leaf_scores[cid] = target_weights[i];
                    }
                }
            }
        }

        trees.retain(|t| !t.is_empty());
        if trees.is_empty() {
            return Err("ONNX tree ensemble contains no trees".into());
        }

        Ok(Self {
            classes,
            encoder,
            trees,
            average,
        })
    }

    fn eval_scores(&self, encoded: &[f64]) -> Vec<f32> {
        let k = self.classes.len();
        let mut acc = vec![0.0f32; k];
        for tree in &self.trees {
            let mut idx = 0usize;
            for _ in 0..MAX_TREE_TRAVERSAL_DEPTH {
                let Some(node) = tree.get(idx) else {
                    break;
                };
                if node.is_leaf {
                    for c in 0..k {
                        acc[c] += node.leaf_scores[c];
                    }
                    break;
                }
                let v = encoded.get(node.feature_id).copied().unwrap_or(0.0) as f32;
                let go_true = if node.mode_lt {
                    v < node.threshold
                } else {
                    v <= node.threshold
                };
                idx = if go_true {
                    node.true_child
                } else {
                    node.false_child
                };
            }
        }
        if self.average && !self.trees.is_empty() {
            let inv = 1.0 / (self.trees.len() as f32);
            for v in &mut acc {
                *v *= inv;
            }
        }
        acc
    }
}

impl IsolatedRlModel for IsolatedOnnxTreeModel {
    fn uses_features(&self) -> bool {
        true
    }

    fn predict(
        &self,
        _state_key: &str,
        features: Option<&FeatureMap>,
        valid_actions: &[String],
    ) -> String {
        let encoded = match features {
            Some(f) => self.encoder.encode_map(f),
            None => vec![0.0; self.encoder.encoded_features.len()],
        };
        let scores = self.eval_scores(&encoded);
        pick_best_action(&self.classes, &scores, valid_actions)
    }
}

fn extract_f32_tensor(t: &TensorProto) -> Result<Vec<f32>, String> {
    if !t.float_data.is_empty() {
        if !t.float_data.iter().all(|v| v.is_finite()) {
            return Err("ONNX tensor contains non-finite float".into());
        }
        return Ok(t.float_data.clone());
    }
    if !t.raw_data.is_empty() {
        if t.raw_data.len() % 4 != 0 {
            return Err("ONNX raw_data float tensor length is not a multiple of 4".into());
        }
        let mut out = Vec::with_capacity(t.raw_data.len() / 4);
        for chunk in t.raw_data.chunks_exact(4) {
            let v = f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]);
            if !v.is_finite() {
                return Err("ONNX raw_data tensor contains non-finite float".into());
            }
            out.push(v);
        }
        return Ok(out);
    }
    Err(format!("ONNX tensor '{}' has no float data", t.name))
}

fn resolve_classes(config: &Value, fallback_actions: &[String]) -> Vec<String> {
    if let Some(arr) = config.get("classes").and_then(Value::as_array) {
        let out: Vec<String> = arr
            .iter()
            .filter_map(|v| v.as_str().map(str::trim))
            .filter(|s| !s.is_empty())
            .map(String::from)
            .collect();
        if !out.is_empty() {
            return out;
        }
    }
    fallback_actions.to_vec()
}

fn pick_best_action(classes: &[String], scores: &[f32], valid_actions: &[String]) -> String {
    let allowed: Vec<usize> = if valid_actions.is_empty() {
        (0..classes.len()).collect()
    } else {
        let idxs: Vec<usize> = classes
            .iter()
            .enumerate()
            .filter(|(_, c)| valid_actions.iter().any(|v| v == *c))
            .map(|(i, _)| i)
            .collect();
        if idxs.is_empty() {
            (0..classes.len()).collect()
        } else {
            idxs
        }
    };

    let Some(&first) = allowed.first() else {
        return String::new();
    };
    let mut best_i = first;
    let mut best_s = f32::NEG_INFINITY;
    for i in allowed {
        let s = scores.get(i).copied().unwrap_or(0.0);
        if s > best_s {
            best_s = s;
            best_i = i;
        }
    }
    classes[best_i].clone()
}

/// Normalizes a supported model type identifier or alias.
pub fn normalize_model_type(raw: &str) -> Option<&'static str> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "q-learning" | "q_learning" | "qlearning" | "q-table" | "q_table" => Some("q-learning"),
        "dqn" | "deep_q_network" | "deep-q-network" => Some("dqn"),
        "decision-tree" | "decision_tree" | "decisiontree" | "dt" | "cart" => Some("decision-tree"),
        "random-forest" | "random_forest" | "randomforest" | "rf" => Some("random-forest"),
        _ => None,
    }
}

/// Resolves and constructs an isolated model from config and raw R2 artifact bytes.
pub fn build_isolated_model(
    config: &Value,
    actions: Vec<String>,
    policy_bytes: &[u8],
) -> Result<Box<dyn IsolatedRlModel>, String> {
    let raw_model = config
        .get("model")
        .and_then(Value::as_str)
        .or_else(|| config.get("modelType").and_then(Value::as_str))
        .or_else(|| config.get("model_type").and_then(Value::as_str))
        .unwrap_or("");

    let canonical = normalize_model_type(raw_model)
        .ok_or_else(|| format!("Unsupported model type '{raw_model}'"))?;

    match canonical {
        "q-learning" => {
            let model = IsolatedQLearningModel::from_policy_bytes(actions, policy_bytes)?;
            Ok(Box::new(model))
        }
        "dqn" => {
            let model = IsolatedOnnxDqnModel::from_onnx(config, actions, policy_bytes)?;
            Ok(Box::new(model))
        }
        "decision-tree" | "random-forest" => {
            let model = IsolatedOnnxTreeModel::from_onnx(config, actions, policy_bytes)?;
            Ok(Box::new(model))
        }
        other => Err(format!("Unsupported model type '{other}'")),
    }
}
