use crate::classifier::DecisionTreeClassifier;
use crate::config::{
    ClassWeight, Criterion, MAX_HARD_DEPTH, is_valid_action_list, param_not_found,
};
use immitation_shared::ParamValue;

pub fn get_dt_param(clf: &DecisionTreeClassifier, key: &str) -> Option<ParamValue> {
    match key {
        "criterion" => Some(ParamValue::Text(clf.config.criterion.as_str().into())),
        "maxDepth" | "max_depth" => Some(ParamValue::Number(
            clf.config.max_depth.unwrap_or(0) as f64,
        )),
        "minSamplesSplit" | "min_samples_split" => {
            Some(ParamValue::Number(clf.config.min_samples_split as f64))
        }
        "minSamplesLeaf" | "min_samples_leaf" => {
            Some(ParamValue::Number(clf.config.min_samples_leaf as f64))
        }
        "minImpurityDecrease" | "min_impurity_decrease" => {
            Some(ParamValue::Number(clf.config.min_impurity_decrease))
        }
        "classWeight" | "class_weight" => {
            Some(ParamValue::Text(clf.config.class_weight.as_str().into()))
        }
        "actions" => Some(ParamValue::StringList(clf.config.actions.clone())),
        _ => None,
    }
}

pub fn set_dt_param(
    clf: &mut DecisionTreeClassifier,
    key: &str,
    value: ParamValue,
) -> Result<(), String> {
    match (key, &value) {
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
