use std::collections::{BTreeMap, HashMap, HashSet};

use game_shared::{DerivedPipeline, DerivedValue};
use immitation_shared::{Dataset, FeatureValue, Sample};
use serde_json::Value;

fn feature_value_to_derived(v: &FeatureValue) -> DerivedValue {
    match v {
        FeatureValue::Bool(b) => DerivedValue::Bool(*b),
        FeatureValue::Number(n) => DerivedValue::Number(*n),
        FeatureValue::Text(s) => DerivedValue::Text(s.clone()),
    }
}

fn derived_to_feature_value(v: DerivedValue) -> FeatureValue {
    match v {
        DerivedValue::Bool(b) => FeatureValue::Bool(b),
        DerivedValue::Number(n) => FeatureValue::Number(if n.is_finite() { n } else { 0.0 }),
        DerivedValue::Text(s) => FeatureValue::Text(s),
    }
}

/// Evaluates `feature_specs` (`DerivedPipeline`) against each sample's raw observations,
/// enforcing `allowed_variables` scope if non-empty. Falls back to filtering by `requested_features`.
pub fn apply_feature_specs(
    raw_ds: Dataset,
    feature_specs: Option<&Value>,
    requested_features: Option<&[String]>,
    allowed_variables: &Value,
) -> Result<Dataset, String> {
    let has_specs = feature_specs
        .and_then(Value::as_object)
        .map(|m| !m.is_empty())
        .unwrap_or(false);

    if has_specs {
        let specs_json = serde_json::to_string(feature_specs.unwrap())
            .map_err(|e| format!("Invalid feature_specs: {e}"))?;
        let pipeline = DerivedPipeline::from_json(&specs_json)?;

        if let Some(var_obj) = allowed_variables.as_object() {
            if !var_obj.is_empty() {
                let allowed: HashSet<String> = var_obj.keys().cloned().collect();
                pipeline.validate_vars(&allowed, "feature")?;
            }
        }

        let feat_names: Vec<String> = pipeline.keys().into_iter().map(String::from).collect();
        let mut samples = Vec::with_capacity(raw_ds.samples.len());
        for sample in &raw_ds.samples {
            let mut env: HashMap<String, DerivedValue> = sample
                .features
                .iter()
                .map(|(k, v)| (k.clone(), feature_value_to_derived(v)))
                .collect();
            let evaluated = pipeline.eval(&mut env);
            let mut next_features = BTreeMap::new();
            for (name, val) in evaluated {
                next_features.insert(name, derived_to_feature_value(val));
            }
            samples.push(Sample {
                features: next_features,
                action: sample.action.clone(),
            });
        }

        return Ok(Dataset {
            features: feat_names,
            samples,
        });
    }

    if let Some(req) = requested_features {
        let filtered: Vec<String> = req
            .iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty() && raw_ds.features.contains(s))
            .collect();
        if !filtered.is_empty() {
            return Ok(Dataset {
                features: filtered,
                samples: raw_ds.samples,
            });
        }
    }

    Ok(raw_ds)
}
