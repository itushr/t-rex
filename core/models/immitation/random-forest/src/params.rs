use crate::classifier::RandomForestClassifier;
use crate::config::{MaxFeatures, is_valid_action_list, param_not_found};
use decision_tree::{ClassWeight, Criterion, config::MAX_HARD_DEPTH};
use immitation_shared::ParamValue;

pub fn get_rf_param(clf: &RandomForestClassifier, key: &str) -> Option<ParamValue> {
    match key {
        "nEstimators" | "n_estimators" => Some(ParamValue::Number(clf.config.n_estimators as f64)),
        "criterion" => Some(ParamValue::Text(clf.config.criterion.as_str().into())),
        "maxDepth" | "max_depth" => {
            Some(ParamValue::Number(clf.config.max_depth.unwrap_or(0) as f64))
        }
        "minSamplesSplit" | "min_samples_split" => {
            Some(ParamValue::Number(clf.config.min_samples_split as f64))
        }
        "minSamplesLeaf" | "min_samples_leaf" => {
            Some(ParamValue::Number(clf.config.min_samples_leaf as f64))
        }
        "minImpurityDecrease" | "min_impurity_decrease" => {
            Some(ParamValue::Number(clf.config.min_impurity_decrease))
        }
        "maxFeatures" | "max_features" => {
            Some(ParamValue::Text(clf.config.max_features.as_str().into()))
        }
        "bootstrap" => Some(ParamValue::Bool(clf.config.bootstrap)),
        "classWeight" | "class_weight" => {
            Some(ParamValue::Text(clf.config.class_weight.as_str().into()))
        }
        "actions" => Some(ParamValue::StringList(clf.config.actions.clone())),
        _ => None,
    }
}

pub fn set_rf_param(
    clf: &mut RandomForestClassifier,
    key: &str,
    value: ParamValue,
) -> Result<(), String> {
    match (key, &value) {
        ("nEstimators" | "n_estimators", ParamValue::Number(v)) if v.is_finite() => {
            clf.config.n_estimators = ((*v).round() as usize).clamp(1, 500);
        }
        ("criterion", ParamValue::Text(s)) => {
            let Some(c) = Criterion::parse(s) else {
                return Err(format!("Unsupported criterion '{s}' (expected 'gini' or 'entropy')"));
            };
            clf.config.criterion = c;
        }
        ("maxDepth" | "max_depth", ParamValue::Number(v)) if v.is_finite() => {
            let n = (*v).max(0.0).round() as usize;
            clf.config.max_depth = if n == 0 { None } else { Some(n.min(MAX_HARD_DEPTH)) };
        }
        ("minSamplesSplit" | "min_samples_split", ParamValue::Number(v)) if v.is_finite() => {
            clf.config.min_samples_split = ((*v).round() as usize).clamp(2, 10_000);
        }
        ("minSamplesLeaf" | "min_samples_leaf", ParamValue::Number(v)) if v.is_finite() => {
            clf.config.min_samples_leaf = ((*v).round() as usize).clamp(1, 10_000);
        }
        ("minImpurityDecrease" | "min_impurity_decrease", ParamValue::Number(v))
            if v.is_finite() =>
        {
            clf.config.min_impurity_decrease = v.max(0.0);
        }
        ("maxFeatures" | "max_features", ParamValue::Text(s)) => {
            let Some(mf) = MaxFeatures::parse(s) else {
                return Err(format!("Unsupported maxFeatures '{s}' (expected 'sqrt', 'log2', or 'all')"));
            };
            clf.config.max_features = mf;
        }
        ("bootstrap", ParamValue::Bool(b)) => {
            clf.config.bootstrap = *b;
        }
        ("classWeight" | "class_weight", ParamValue::Text(s)) => {
            let Some(cw) = ClassWeight::parse(s) else {
                return Err(format!("Unsupported classWeight '{s}' (expected 'none' or 'balanced')"));
            };
            clf.config.class_weight = cw;
        }
        ("actions", _) => {
            if let Some(a) = is_valid_action_list(&value) {
                clf.config.actions = a;
            } else {
                return param_not_found(key);
            }
        }
        _ => return param_not_found(key),
    }
    Ok(())
}
