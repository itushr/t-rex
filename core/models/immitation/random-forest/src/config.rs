use decision_tree::{ClassWeight, Criterion, config::MAX_HARD_DEPTH};
use immitation_shared::{ParamDescriptor, ParamKind, ParamValue};
use serde::{Deserialize, Serialize};

fn default_actions() -> Vec<String> {
    vec!["stand".into(), "jump".into(), "duck".into()]
}

fn default_n_estimators() -> usize {
    25
}

fn default_max_depth() -> Option<usize> {
    Some(10)
}

fn default_min_samples_split() -> usize {
    2
}

fn default_min_samples_leaf() -> usize {
    1
}

fn default_true() -> bool {
    true
}

fn default_class_weight() -> ClassWeight {
    ClassWeight::Balanced
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MaxFeatures {
    #[default]
    Sqrt,
    Log2,
    All,
}

impl MaxFeatures {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Sqrt => "sqrt",
            Self::Log2 => "log2",
            Self::All => "all",
        }
    }

    pub fn parse(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "sqrt" => Some(Self::Sqrt),
            "log2" => Some(Self::Log2),
            "all" | "none" | "auto" => Some(Self::All),
            _ => None,
        }
    }

    pub fn resolve(self, n_features: usize) -> usize {
        if n_features <= 1 {
            return n_features.max(1);
        }
        match self {
            Self::Sqrt => (n_features as f64).sqrt().floor().max(1.0) as usize,
            Self::Log2 => (n_features as f64).log2().floor().max(1.0) as usize,
            Self::All => n_features,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RandomForestConfig {
    #[serde(default = "default_actions")]
    pub actions: Vec<String>,
    #[serde(default = "default_n_estimators", alias = "nEstimators")]
    pub n_estimators: usize,
    #[serde(default)]
    pub criterion: Criterion,
    #[serde(default = "default_max_depth", alias = "maxDepth")]
    pub max_depth: Option<usize>,
    #[serde(default = "default_min_samples_split", alias = "minSamplesSplit")]
    pub min_samples_split: usize,
    #[serde(default = "default_min_samples_leaf", alias = "minSamplesLeaf")]
    pub min_samples_leaf: usize,
    #[serde(default, alias = "minImpurityDecrease")]
    pub min_impurity_decrease: f64,
    #[serde(default, alias = "maxFeatures")]
    pub max_features: MaxFeatures,
    #[serde(default = "default_true")]
    pub bootstrap: bool,
    #[serde(default = "default_class_weight", alias = "classWeight")]
    pub class_weight: ClassWeight,
    #[serde(default)]
    pub seed: Option<u64>,
}

impl Default for RandomForestConfig {
    fn default() -> Self {
        Self {
            actions: default_actions(),
            n_estimators: default_n_estimators(),
            criterion: Criterion::Gini,
            max_depth: default_max_depth(),
            min_samples_split: default_min_samples_split(),
            min_samples_leaf: default_min_samples_leaf(),
            min_impurity_decrease: 0.0,
            max_features: MaxFeatures::Sqrt,
            bootstrap: true,
            class_weight: ClassWeight::Balanced,
            seed: None,
        }
    }
}

impl RandomForestConfig {
    pub fn effective_max_depth(&self) -> usize {
        match self.max_depth {
            Some(0) | None => MAX_HARD_DEPTH,
            Some(d) => d.clamp(1, MAX_HARD_DEPTH),
        }
    }

    pub fn effective_n_estimators(&self) -> usize {
        self.n_estimators.clamp(1, 500)
    }
}

pub fn rf_params_schema() -> Vec<ParamDescriptor> {
    vec![
        ParamDescriptor { key: "nEstimators", kind: ParamKind::Number, label: "Number of Trees" },
        ParamDescriptor { key: "criterion", kind: ParamKind::Text, label: "Split Criterion" },
        ParamDescriptor { key: "maxDepth", kind: ParamKind::Number, label: "Max Depth" },
        ParamDescriptor { key: "minSamplesSplit", kind: ParamKind::Number, label: "Min Samples Split" },
        ParamDescriptor { key: "minSamplesLeaf", kind: ParamKind::Number, label: "Min Samples Leaf" },
        ParamDescriptor { key: "minImpurityDecrease", kind: ParamKind::Number, label: "Min Impurity Decrease" },
        ParamDescriptor { key: "maxFeatures", kind: ParamKind::Text, label: "Max Features" },
        ParamDescriptor { key: "bootstrap", kind: ParamKind::Bool, label: "Bootstrap Sampling" },
        ParamDescriptor { key: "classWeight", kind: ParamKind::Text, label: "Class Weight" },
        ParamDescriptor { key: "actions", kind: ParamKind::StringList, label: "Actions" },
    ]
}

pub fn is_valid_action_list(v: &ParamValue) -> Option<Vec<String>> {
    match v {
        ParamValue::StringList(list) if !list.is_empty() => Some(list.clone()),
        _ => None,
    }
}

pub fn param_not_found(key: &str) -> Result<(), String> {
    Err(format!("Invalid random-forest param or type for '{key}'"))
}
