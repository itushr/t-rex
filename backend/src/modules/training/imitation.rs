use std::time::{Duration, Instant};

use decision_tree::{DecisionTreeClassifier, DecisionTreeConfig};
use immitation_shared::{Dataset, ImitationModel, ParamValue, TrainMetrics};
use random_forest::{RandomForestClassifier, RandomForestConfig};
use serde_json::{json, Value};

use crate::modules::export::onnx::{export_decision_tree_onnx, export_random_forest_onnx};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImitationAlgo {
    DecisionTree,
    RandomForest,
}

impl ImitationAlgo {
    pub fn parse(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "decision-tree"
            | "decision_tree"
            | "decision_tree_classifier"
            | "descission_tree_classifier"
            | "decisiontree"
            | "dt"
            | "cart" => Some(Self::DecisionTree),
            "random-forest"
            | "random_forest"
            | "random_forest_classifier"
            | "randomforest"
            | "rf" => Some(Self::RandomForest),
            _ => None,
        }
    }

    pub fn slug(self) -> &'static str {
        match self {
            Self::DecisionTree => "decision-tree",
            Self::RandomForest => "random-forest",
        }
    }

    pub fn model_type(self) -> &'static str {
        match self {
            Self::DecisionTree => "decision_tree",
            Self::RandomForest => "random_forest",
        }
    }

    pub fn display_name(self) -> &'static str {
        match self {
            Self::DecisionTree => "Decision Tree",
            Self::RandomForest => "Random Forest",
        }
    }
}

pub fn format_algo_display_name(raw: &str) -> String {
    if let Some(algo) = ImitationAlgo::parse(raw) {
        return algo.display_name().to_string();
    }
    raw.trim()
        .to_ascii_lowercase()
        .split(['-', '_', ' '])
        .filter(|s| !s.is_empty())
        .map(|part| {
            let mut chars = part.chars();
            match chars.next() {
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn apply_imitation_params<M: ImitationModel>(
    clf: &mut M,
    params: Option<&Value>,
    actions: &[String],
) {
    if !actions.is_empty() {
        let _ = clf.set_param("actions", ParamValue::StringList(actions.to_vec()));
    }
    let Some(obj) = params.and_then(Value::as_object) else {
        return;
    };
    for (k, v) in obj {
        let parsed = match v {
            Value::Bool(b) => Some(ParamValue::Bool(*b)),
            Value::Number(n) => n.as_f64().filter(|f| f.is_finite()).map(ParamValue::Number),
            Value::String(s) => Some(ParamValue::Text(s.clone())),
            Value::Array(arr) => Some(ParamValue::StringList(
                arr.iter()
                    .filter_map(|x| x.as_str().map(String::from))
                    .collect(),
            )),
            _ => None,
        };
        if let Some(pv) = parsed {
            let _ = clf.set_param(k, pv);
        }
    }
}

pub enum TrainedImitationModel {
    DecisionTree(DecisionTreeClassifier),
    RandomForest(RandomForestClassifier),
}

impl TrainedImitationModel {
    pub fn export_onnx(&self) -> Result<Vec<u8>, String> {
        match self {
            Self::DecisionTree(clf) => export_decision_tree_onnx(clf),
            Self::RandomForest(clf) => export_random_forest_onnx(clf),
        }
    }

    pub fn eval_summary_line(&self) -> String {
        match self {
            Self::DecisionTree(clf) => format!(
                "depth: {} · nodes: {} · leaves: {} · criterion: {}",
                clf.depth,
                clf.node_count,
                clf.leaf_count,
                clf.config.criterion.as_str()
            ),
            Self::RandomForest(clf) => format!(
                "trees: {} · depth: {} · nodes: {} · leaves: {} · criterion: {}",
                clf.trees.len(),
                clf.max_depth_reached,
                clf.total_node_count,
                clf.total_leaf_count,
                clf.config.criterion.as_str()
            ),
        }
    }

    pub fn params_json(&self) -> Value {
        match self {
            Self::DecisionTree(clf) => serde_json::to_value(&clf.config).unwrap_or(Value::Null),
            Self::RandomForest(clf) => serde_json::to_value(&clf.config).unwrap_or(Value::Null),
        }
    }

    pub fn classes(&self) -> &[String] {
        match self {
            Self::DecisionTree(clf) => &clf.classes,
            Self::RandomForest(clf) => &clf.classes,
        }
    }

    pub fn encoder_json(&self) -> Value {
        match self {
            Self::DecisionTree(clf) => serde_json::to_value(&clf.encoder).unwrap_or(Value::Null),
            Self::RandomForest(clf) => serde_json::to_value(&clf.encoder).unwrap_or(Value::Null),
        }
    }

    pub fn metrics_json(&self, accuracy: f64, samples: usize, elapsed_ms: Option<u128>) -> Value {
        match self {
            Self::DecisionTree(clf) => {
                let mut v = json!({
                    "accuracy": accuracy,
                    "samples": samples,
                    "depth": clf.depth,
                    "nodeCount": clf.node_count,
                    "leafCount": clf.leaf_count,
                    "featureImportances": clf.feature_importances,
                });
                if let (Some(ms), Some(obj)) = (elapsed_ms, v.as_object_mut()) {
                    obj.insert("elapsedMs".into(), json!(ms));
                }
                v
            }
            Self::RandomForest(clf) => {
                let mut v = json!({
                    "accuracy": accuracy,
                    "samples": samples,
                    "nEstimators": clf.trees.len(),
                    "depth": clf.max_depth_reached,
                    "nodeCount": clf.total_node_count,
                    "leafCount": clf.total_leaf_count,
                    "featureImportances": clf.feature_importances,
                });
                if let (Some(ms), Some(obj)) = (elapsed_ms, v.as_object_mut()) {
                    obj.insert("elapsedMs".into(), json!(ms));
                }
                v
            }
        }
    }
}

pub struct ImitationFitOutput {
    pub model: TrainedImitationModel,
    pub metrics: TrainMetrics,
    pub elapsed: Duration,
}

/// Initializes and fits a supervised imitation model on a blocking thread.
pub async fn fit_imitation_model(
    algo: ImitationAlgo,
    dataset: Dataset,
    params: Option<Value>,
    actions: Vec<String>,
) -> Result<ImitationFitOutput, String> {
    tokio::task::spawn_blocking(move || {
        let start = Instant::now();
        let (model, metrics) = match algo {
            ImitationAlgo::DecisionTree => {
                let mut clf = DecisionTreeClassifier::new(DecisionTreeConfig::default());
                apply_imitation_params(&mut clf, params.as_ref(), &actions);
                let metrics = clf.fit(&dataset)?;
                (TrainedImitationModel::DecisionTree(clf), metrics)
            }
            ImitationAlgo::RandomForest => {
                let mut clf = RandomForestClassifier::new(RandomForestConfig::default());
                apply_imitation_params(&mut clf, params.as_ref(), &actions);
                let metrics = clf.fit(&dataset)?;
                (TrainedImitationModel::RandomForest(clf), metrics)
            }
        };
        Ok(ImitationFitOutput {
            model,
            metrics,
            elapsed: start.elapsed(),
        })
    })
    .await
    .map_err(|_| "Training worker terminated unexpectedly".to_string())?
}
