use immitation_shared::{ParamDescriptor, ParamKind, ParamValue};
use serde::{Deserialize, Serialize};

pub const MAX_HARD_DEPTH: usize = 32;

fn default_actions() -> Vec<String> {
    vec!["stand".into(), "jump".into(), "duck".into()]
}

fn default_max_depth() -> Option<usize> {
    Some(8)
}

fn default_min_samples_split() -> usize {
    2
}

fn default_min_samples_leaf() -> usize {
    1
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Criterion {
    #[default]
    Gini,
    Entropy,
}

impl Criterion {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Gini => "gini",
            Self::Entropy => "entropy",
        }
    }

    pub fn parse(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "gini" => Some(Self::Gini),
            "entropy" | "log_loss" => Some(Self::Entropy),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ClassWeight {
    #[default]
    None,
    Balanced,
}

impl ClassWeight {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::None => "none",
            Self::Balanced => "balanced",
        }
    }

    pub fn parse(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "" | "none" | "uniform" => Some(Self::None),
            "balanced" => Some(Self::Balanced),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionTreeConfig {
    #[serde(default = "default_actions")]
    pub actions: Vec<String>,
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
    #[serde(default, alias = "classWeight")]
    pub class_weight: ClassWeight,
    #[serde(default)]
    pub seed: Option<u64>,
}

impl Default for DecisionTreeConfig {
    fn default() -> Self {
        Self {
            actions: default_actions(),
            criterion: Criterion::Gini,
            max_depth: default_max_depth(),
            min_samples_split: default_min_samples_split(),
            min_samples_leaf: default_min_samples_leaf(),
            min_impurity_decrease: 0.0,
            class_weight: ClassWeight::None,
            seed: None,
        }
    }
}

impl DecisionTreeConfig {
    pub fn effective_max_depth(&self) -> usize {
        match self.max_depth {
            Some(0) | None => MAX_HARD_DEPTH,
            Some(d) => d.clamp(1, MAX_HARD_DEPTH),
        }
    }
}

pub fn dt_params_schema() -> Vec<ParamDescriptor> {
    vec![
        ParamDescriptor { key: "criterion", kind: ParamKind::Text, label: "Split Criterion" },
        ParamDescriptor { key: "maxDepth", kind: ParamKind::Number, label: "Max Depth" },
        ParamDescriptor { key: "minSamplesSplit", kind: ParamKind::Number, label: "Min Samples Split" },
        ParamDescriptor { key: "minSamplesLeaf", kind: ParamKind::Number, label: "Min Samples Leaf" },
        ParamDescriptor { key: "minImpurityDecrease", kind: ParamKind::Number, label: "Min Impurity Decrease" },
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
    Err(format!("Invalid decision-tree param or type for '{key}'"))
}
