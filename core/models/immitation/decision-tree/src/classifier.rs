use crate::config::{DecisionTreeConfig, dt_params_schema};
use crate::params::{get_dt_param, set_dt_param};
use crate::tree::{DecisionNode, build_cart_tree};
use immitation_shared::{
    Dataset, FeatureEncoder, FeatureMap, ImitationModel, ParamDescriptor, ParamValue, Prediction,
    TrainMetrics, accuracy_score,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SerializedDecisionTree {
    #[serde(default = "default_version")]
    version: u32,
    #[serde(default = "default_model_type")]
    model_type: String,
    classes: Vec<String>,
    encoder: FeatureEncoder,
    #[serde(default)]
    params: DecisionTreeConfig,
    #[serde(default)]
    accuracy: f64,
    #[serde(default)]
    samples: usize,
    #[serde(default)]
    feature_importances: BTreeMap<String, f64>,
    tree: Option<DecisionNode>,
}

fn default_version() -> u32 {
    1
}

fn default_model_type() -> String {
    "decision_tree".into()
}

/// Pure-Rust CART Decision Tree Classifier for imitation learning (native & WASM).
#[derive(Debug, Clone)]
pub struct DecisionTreeClassifier {
    pub config: DecisionTreeConfig,
    pub encoder: FeatureEncoder,
    pub classes: Vec<String>,
    pub root: Option<DecisionNode>,
    pub depth: usize,
    pub node_count: usize,
    pub leaf_count: usize,
    pub train_accuracy: f64,
    pub train_samples: usize,
    pub feature_importances: BTreeMap<String, f64>,
}

impl DecisionTreeClassifier {
    pub fn new(config: DecisionTreeConfig) -> Self {
        let classes = config.actions.clone();
        Self {
            config,
            encoder: FeatureEncoder::default(),
            classes,
            root: None,
            depth: 0,
            node_count: 0,
            leaf_count: 0,
            train_accuracy: 0.0,
            train_samples: 0,
            feature_importances: BTreeMap::new(),
        }
    }

    fn predict_from_encoded(&self, encoded: &[f64], valid_actions: &[String]) -> Prediction {
        let Some(ref root) = self.root else {
            let fallback = valid_actions
                .first()
                .or_else(|| self.config.actions.first())
                .cloned()
                .unwrap_or_default();
            return Prediction {
                action: fallback,
                probabilities: BTreeMap::new(),
                path: Vec::new(),
            };
        };

        let (leaf, path) = root.traverse(encoded);
        let action = if valid_actions.is_empty()
            || valid_actions.iter().any(|a| a == &leaf.prediction)
        {
            leaf.prediction.clone()
        } else {
            let mut best = valid_actions[0].as_str();
            let mut best_p = f64::NEG_INFINITY;
            for cand in valid_actions {
                let p = leaf.distribution.get(cand.as_str()).copied().unwrap_or(0.0);
                if p > best_p {
                    best_p = p;
                    best = cand.as_str();
                }
            }
            best.to_string()
        };

        Prediction {
            action,
            probabilities: leaf.distribution.clone(),
            path,
        }
    }
}

impl ImitationModel for DecisionTreeClassifier {
    fn id(&self) -> &'static str {
        "decision_tree"
    }

    fn actions(&self) -> &[String] {
        if !self.classes.is_empty() {
            &self.classes
        } else {
            &self.config.actions
        }
    }

    fn set_actions(&mut self, actions: Vec<String>) {
        if !actions.is_empty() {
            self.config.actions = actions;
        }
    }

    fn features(&self) -> &[String] {
        &self.encoder.raw_features
    }

    fn fit(&mut self, dataset: &Dataset) -> Result<TrainMetrics, String> {
        let encoded = FeatureEncoder::fit_transform(dataset)?;
        let built = build_cart_tree(
            &encoded.x,
            &encoded.y,
            &encoded.classes,
            &encoded.encoder.encoded_features,
            &self.config,
        )?;

        let class_idx: BTreeMap<&str, usize> = encoded
            .classes
            .iter()
            .enumerate()
            .map(|(i, c)| (c.as_str(), i))
            .collect();

        let preds: Vec<usize> = encoded
            .x
            .iter()
            .map(|row| {
                let (leaf, _) = built.root.traverse(row);
                *class_idx.get(leaf.prediction.as_str()).unwrap_or(&0)
            })
            .collect();
        let acc = accuracy_score(&encoded.y, &preds);

        self.encoder = encoded.encoder;
        self.classes = encoded.classes.clone();
        self.config.actions = encoded.classes.clone();
        self.root = Some(built.root);
        self.depth = built.depth;
        self.node_count = built.node_count;
        self.leaf_count = built.leaf_count;
        self.train_accuracy = acc;
        self.train_samples = encoded.y.len();
        self.feature_importances = built.feature_importances;

        Ok(TrainMetrics {
            accuracy: acc,
            samples: self.train_samples,
            classes: self.classes.clone(),
            features: self.encoder.raw_features.clone(),
            extra: json!({
                "depth": self.depth,
                "nodeCount": self.node_count,
                "leafCount": self.leaf_count,
                "encodedFeatures": self.encoder.encoded_features,
                "featureImportances": self.feature_importances,
            }),
        })
    }

    fn predict(&self, features: &FeatureMap, valid_actions: &[String]) -> String {
        self.predict_detail(features, valid_actions).action
    }

    fn predict_detail(&self, features: &FeatureMap, valid_actions: &[String]) -> Prediction {
        let encoded = self.encoder.encode_map(features);
        self.predict_from_encoded(&encoded, valid_actions)
    }

    fn predict_vector(&self, vector: &[f64], valid_actions: &[String]) -> String {
        let encoded = self.encoder.encode_vector(vector);
        self.predict_from_encoded(&encoded, valid_actions).action
    }

    fn is_fitted(&self) -> bool {
        self.root.is_some()
    }

    fn params_schema(&self) -> Vec<ParamDescriptor> {
        dt_params_schema()
    }

    fn get_param(&self, key: &str) -> Option<ParamValue> {
        get_dt_param(self, key)
    }

    fn set_param(&mut self, key: &str, value: ParamValue) -> Result<(), String> {
        set_dt_param(self, key, value)
    }

    fn inspect_json(&self) -> Value {
        let tree_val = self
            .root
            .as_ref()
            .map(DecisionNode::to_inspect_json)
            .unwrap_or(Value::Null);
        let trees = if tree_val.is_null() {
            Vec::new()
        } else {
            vec![tree_val.clone()]
        };

        json!({
            "model_type": "decision_tree",
            "n_estimators": if self.root.is_some() { 1 } else { 0 },
            "tree": tree_val,
            "trees": trees,
            "summary": {
                "isFitted": self.root.is_some(),
                "depth": self.depth,
                "nodeCount": self.node_count,
                "leafCount": self.leaf_count,
                "accuracy": self.train_accuracy,
                "samples": self.train_samples,
                "criterion": self.config.criterion.as_str(),
                "features": self.encoder.raw_features,
                "encodedFeatures": self.encoder.encoded_features,
                "classes": self.classes,
                "featureImportances": self.feature_importances,
            }
        })
    }

    fn export_model_json(&self) -> Value {
        let payload = SerializedDecisionTree {
            version: 1,
            model_type: "decision_tree".into(),
            classes: self.classes.clone(),
            encoder: self.encoder.clone(),
            params: self.config.clone(),
            accuracy: self.train_accuracy,
            samples: self.train_samples,
            feature_importances: self.feature_importances.clone(),
            tree: self.root.clone(),
        };
        serde_json::to_value(payload).unwrap_or(Value::Null)
    }

    fn import_model_json(&mut self, json_str: &str) -> Result<(), String> {
        let parsed: SerializedDecisionTree = serde_json::from_str(json_str)
            .map_err(|e| format!("Invalid decision tree model JSON: {e}"))?;

        if parsed.tree.is_some() && parsed.encoder.encoded_features.is_empty() {
            return Err("Serialized decision tree is missing encoder features".into());
        }

        let (depth, node_count, leaf_count) = parsed
            .tree
            .as_ref()
            .map(DecisionNode::stats)
            .unwrap_or((0, 0, 0));

        self.config = parsed.params;
        if !parsed.classes.is_empty() {
            self.config.actions = parsed.classes.clone();
        }
        self.classes = parsed.classes;
        self.encoder = parsed.encoder;
        self.root = parsed.tree;
        self.depth = depth;
        self.node_count = node_count;
        self.leaf_count = leaf_count;
        self.train_accuracy = parsed.accuracy;
        self.train_samples = parsed.samples;
        self.feature_importances = parsed.feature_importances;
        Ok(())
    }

    fn reset(&mut self) {
        self.encoder = FeatureEncoder::default();
        self.classes = self.config.actions.clone();
        self.root = None;
        self.depth = 0;
        self.node_count = 0;
        self.leaf_count = 0;
        self.train_accuracy = 0.0;
        self.train_samples = 0;
        self.feature_importances.clear();
    }
}
