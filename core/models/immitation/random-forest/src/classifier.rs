use crate::config::{RandomForestConfig, rf_params_schema};
use crate::params::{get_rf_param, set_rf_param};
use decision_tree::{DecisionNode, DecisionTreeConfig, build_cart_tree_with_options};
use immitation_shared::{
    Dataset, FeatureEncoder, FeatureMap, ImitationModel, ImitationRng, ParamDescriptor, ParamValue,
    Prediction, TrainMetrics, accuracy_score, round4,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SerializedRandomForest {
    #[serde(default = "default_version")]
    version: u32,
    #[serde(default = "default_model_type")]
    model_type: String,
    classes: Vec<String>,
    encoder: FeatureEncoder,
    #[serde(default)]
    params: RandomForestConfig,
    #[serde(default)]
    accuracy: f64,
    #[serde(default)]
    samples: usize,
    #[serde(default)]
    feature_importances: BTreeMap<String, f64>,
    #[serde(default)]
    trees: Vec<DecisionNode>,
}

fn default_version() -> u32 {
    1
}

fn default_model_type() -> String {
    "random_forest".into()
}

/// Pure-Rust Random Forest Classifier (bagged ensemble of CART trees) for imitation learning.
#[derive(Debug, Clone)]
pub struct RandomForestClassifier {
    pub config: RandomForestConfig,
    pub encoder: FeatureEncoder,
    pub classes: Vec<String>,
    pub trees: Vec<DecisionNode>,
    pub max_depth_reached: usize,
    pub total_node_count: usize,
    pub total_leaf_count: usize,
    pub train_accuracy: f64,
    pub train_samples: usize,
    pub feature_importances: BTreeMap<String, f64>,
}

impl RandomForestClassifier {
    pub fn new(config: RandomForestConfig) -> Self {
        let classes = config.actions.clone();
        Self {
            config,
            encoder: FeatureEncoder::default(),
            classes,
            trees: Vec::new(),
            max_depth_reached: 0,
            total_node_count: 0,
            total_leaf_count: 0,
            train_accuracy: 0.0,
            train_samples: 0,
            feature_importances: BTreeMap::new(),
        }
    }

    fn predict_from_encoded(&self, encoded: &[f64], valid_actions: &[String]) -> Prediction {
        if self.trees.is_empty() {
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
        }

        let n_trees = self.trees.len() as f64;
        let mut probs: BTreeMap<String, f64> = self
            .classes
            .iter()
            .map(|c| (c.clone(), 0.0))
            .collect();
        let mut first_path = Vec::new();

        for (i, tree) in self.trees.iter().enumerate() {
            let (leaf, path) = tree.traverse(encoded);
            if i == 0 {
                first_path = path;
            }
            for (cls, &p) in &leaf.distribution {
                *probs.entry(cls.clone()).or_insert(0.0) += p / n_trees;
            }
        }

        let rounded_probs: BTreeMap<String, f64> = probs
            .iter()
            .map(|(k, &v)| (k.clone(), round4(v)))
            .collect();

        let candidates: Vec<&String> = if valid_actions.is_empty() {
            self.classes.iter().collect()
        } else {
            valid_actions.iter().collect()
        };

        let mut best_action = candidates
            .first()
            .map(|s| (*s).clone())
            .unwrap_or_default();
        let mut best_p = f64::NEG_INFINITY;
        for cand in candidates {
            let p = probs.get(cand.as_str()).copied().unwrap_or(0.0);
            if p > best_p {
                best_p = p;
                best_action = cand.clone();
            }
        }

        Prediction {
            action: best_action,
            probabilities: rounded_probs,
            path: first_path,
        }
    }
}

impl ImitationModel for RandomForestClassifier {
    fn id(&self) -> &'static str {
        "random_forest"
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
        let n_samples = encoded.x.len();
        let n_features = encoded.encoder.encoded_features.len();
        let n_estimators = self.config.effective_n_estimators();
        let max_feat = self.config.max_features.resolve(n_features);

        let tree_cfg = DecisionTreeConfig {
            actions: encoded.classes.clone(),
            criterion: self.config.criterion,
            max_depth: self.config.max_depth,
            min_samples_split: self.config.min_samples_split,
            min_samples_leaf: self.config.min_samples_leaf,
            min_impurity_decrease: self.config.min_impurity_decrease,
            class_weight: self.config.class_weight,
            seed: self.config.seed,
        };

        let mut rng = self
            .config
            .seed
            .map(ImitationRng::from_seed)
            .unwrap_or_else(|| ImitationRng::from_seed(42));

        let mut trees = Vec::with_capacity(n_estimators);
        let mut max_depth_reached = 0usize;
        let mut total_nodes = 0usize;
        let mut total_leaves = 0usize;
        let mut imp_acc: BTreeMap<String, f64> = encoded
            .encoder
            .encoded_features
            .iter()
            .map(|f| (f.clone(), 0.0))
            .collect();

        let full_indices: Vec<usize> = (0..n_samples).collect();
        for _ in 0..n_estimators {
            let sample_indices: Vec<usize> = if self.config.bootstrap {
                (0..n_samples)
                    .map(|_| rng.choose_index(n_samples))
                    .collect()
            } else {
                full_indices.clone()
            };

            let built = build_cart_tree_with_options(
                &encoded.x,
                &encoded.y,
                &encoded.classes,
                &encoded.encoder.encoded_features,
                &tree_cfg,
                &sample_indices,
                Some(max_feat),
                Some(&mut rng),
            )?;

            max_depth_reached = max_depth_reached.max(built.depth);
            total_nodes += built.node_count;
            total_leaves += built.leaf_count;
            for (feat, val) in built.feature_importances {
                *imp_acc.entry(feat).or_insert(0.0) += val;
            }
            trees.push(built.root);
        }

        let imp_sum: f64 = imp_acc.values().sum();
        let feature_importances: BTreeMap<String, f64> = imp_acc
            .into_iter()
            .map(|(k, v)| (k, if imp_sum > 0.0 { round4(v / imp_sum) } else { 0.0 }))
            .collect();

        self.encoder = encoded.encoder;
        self.classes = encoded.classes.clone();
        self.config.actions = encoded.classes.clone();
        self.trees = trees;
        self.max_depth_reached = max_depth_reached;
        self.total_node_count = total_nodes;
        self.total_leaf_count = total_leaves;
        self.feature_importances = feature_importances;

        let class_idx: BTreeMap<&str, usize> = self
            .classes
            .iter()
            .enumerate()
            .map(|(i, c)| (c.as_str(), i))
            .collect();

        let preds: Vec<usize> = encoded
            .x
            .iter()
            .map(|row| {
                let pred = self.predict_from_encoded(row, &[]);
                *class_idx.get(pred.action.as_str()).unwrap_or(&0)
            })
            .collect();
        let acc = accuracy_score(&encoded.y, &preds);

        self.train_accuracy = acc;
        self.train_samples = encoded.y.len();

        Ok(TrainMetrics {
            accuracy: acc,
            samples: self.train_samples,
            classes: self.classes.clone(),
            features: self.encoder.raw_features.clone(),
            extra: json!({
                "nEstimators": self.trees.len(),
                "depth": self.max_depth_reached,
                "nodeCount": self.total_node_count,
                "leafCount": self.total_leaf_count,
                "maxFeatures": self.config.max_features.as_str(),
                "bootstrap": self.config.bootstrap,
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
        !self.trees.is_empty()
    }

    fn params_schema(&self) -> Vec<ParamDescriptor> {
        rf_params_schema()
    }

    fn get_param(&self, key: &str) -> Option<ParamValue> {
        get_rf_param(self, key)
    }

    fn set_param(&mut self, key: &str, value: ParamValue) -> Result<(), String> {
        set_rf_param(self, key, value)
    }

    fn inspect_json(&self) -> Value {
        let trees_json: Vec<Value> = self
            .trees
            .iter()
            .map(DecisionNode::to_inspect_json)
            .collect();
        let first_tree = trees_json.first().cloned().unwrap_or(Value::Null);

        json!({
            "model_type": "random_forest",
            "n_estimators": self.trees.len(),
            "tree": first_tree,
            "trees": trees_json,
            "summary": {
                "isFitted": !self.trees.is_empty(),
                "nEstimators": self.trees.len(),
                "depth": self.max_depth_reached,
                "nodeCount": self.total_node_count,
                "leafCount": self.total_leaf_count,
                "accuracy": self.train_accuracy,
                "samples": self.train_samples,
                "criterion": self.config.criterion.as_str(),
                "maxFeatures": self.config.max_features.as_str(),
                "bootstrap": self.config.bootstrap,
                "features": self.encoder.raw_features,
                "encodedFeatures": self.encoder.encoded_features,
                "classes": self.classes,
                "featureImportances": self.feature_importances,
            }
        })
    }

    fn export_model_json(&self) -> Value {
        let payload = SerializedRandomForest {
            version: 1,
            model_type: "random_forest".into(),
            classes: self.classes.clone(),
            encoder: self.encoder.clone(),
            params: self.config.clone(),
            accuracy: self.train_accuracy,
            samples: self.train_samples,
            feature_importances: self.feature_importances.clone(),
            trees: self.trees.clone(),
        };
        serde_json::to_value(payload).unwrap_or(Value::Null)
    }

    fn import_model_json(&mut self, json_str: &str) -> Result<(), String> {
        let parsed: SerializedRandomForest = serde_json::from_str(json_str)
            .map_err(|e| format!("Invalid random forest model JSON: {e}"))?;

        if !parsed.trees.is_empty() && parsed.encoder.encoded_features.is_empty() {
            return Err("Serialized random forest is missing encoder features".into());
        }

        let mut max_d = 0usize;
        let mut nodes = 0usize;
        let mut leaves = 0usize;
        for t in &parsed.trees {
            let (d, n, l) = t.stats();
            max_d = max_d.max(d);
            nodes += n;
            leaves += l;
        }

        self.config = parsed.params;
        if !parsed.classes.is_empty() {
            self.config.actions = parsed.classes.clone();
        }
        self.classes = parsed.classes;
        self.encoder = parsed.encoder;
        self.trees = parsed.trees;
        self.max_depth_reached = max_d;
        self.total_node_count = nodes;
        self.total_leaf_count = leaves;
        self.train_accuracy = parsed.accuracy;
        self.train_samples = parsed.samples;
        self.feature_importances = parsed.feature_importances;
        Ok(())
    }

    fn reset(&mut self) {
        self.encoder = FeatureEncoder::default();
        self.classes = self.config.actions.clone();
        self.trees.clear();
        self.max_depth_reached = 0;
        self.total_node_count = 0;
        self.total_leaf_count = 0;
        self.train_accuracy = 0.0;
        self.train_samples = 0;
        self.feature_importances.clear();
    }
}
