use immitation_shared::{Dataset, FeatureValue};
use serde_json::Value;

fn escape_csv_field(raw: &str) -> String {
    if raw.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", raw.replace('"', "\"\""))
    } else {
        raw.to_string()
    }
}

fn feature_value_to_csv(v: Option<&FeatureValue>) -> String {
    match v {
        Some(FeatureValue::Bool(b)) => b.to_string(),
        Some(FeatureValue::Number(n)) if n.is_finite() => n.to_string(),
        Some(FeatureValue::Text(s)) => escape_csv_field(s),
        _ => "0".to_string(),
    }
}

/// Serializes an imitation `Dataset` to UTF-8 CSV bytes (`<features...>,action`).
pub fn serialize_dataset_csv(dataset: &Dataset) -> Vec<u8> {
    let mut out = String::with_capacity(dataset.samples.len().saturating_mul(64));
    for (idx, feat) in dataset.features.iter().enumerate() {
        if idx > 0 {
            out.push(',');
        }
        out.push_str(&escape_csv_field(feat));
    }
    out.push_str(",action\n");

    for sample in &dataset.samples {
        for (idx, feat) in dataset.features.iter().enumerate() {
            if idx > 0 {
                out.push(',');
            }
            out.push_str(&feature_value_to_csv(sample.features.get(feat)));
        }
        out.push(',');
        out.push_str(&escape_csv_field(&sample.action));
        out.push('\n');
    }
    out.into_bytes()
}

/// Parses a `Dataset` from either raw CSV text or JSON `samples` array, optionally filtering
/// or preserving requested feature columns and retaining only allowed actions.
pub fn parse_dataset_input(
    csv: Option<&str>,
    samples: Option<&Value>,
    requested_features: Option<&[String]>,
    allowed_actions: Option<&[String]>,
    preserve_sample_columns: bool,
) -> Result<Dataset, String> {
    let mut ds = if let Some(csv_raw) = csv {
        Dataset::from_csv(csv_raw, None, requested_features)?
    } else if let Some(samples_val) = samples {
        let mut parsed = Dataset::from_json_value(samples_val)?;
        if let Some(req) = requested_features {
            let filtered: Vec<String> = req
                .iter()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect();
            if !filtered.is_empty() {
                if preserve_sample_columns {
                    let mut union = parsed.features.clone();
                    for f in filtered {
                        if !union.contains(&f) {
                            union.push(f);
                        }
                    }
                    parsed.features = union;
                } else {
                    parsed.features = filtered;
                }
            }
        }
        parsed
    } else {
        return Err("Gameplay samples or CSV dataset is required".into());
    };

    if let Some(actions) = allowed_actions {
        if !actions.is_empty() {
            ds.samples.retain(|s| actions.iter().any(|a| a == &s.action));
        }
    }

    if ds.samples.is_empty() {
        return Err("No valid gameplay samples available".into());
    }
    if ds.features.is_empty() {
        return Err("Dataset contains no features".into());
    }

    Ok(ds)
}

/// Collects sorted distinct action labels present in a dataset.
pub fn collect_distinct_actions(dataset: &Dataset) -> Vec<String> {
    let mut actions: Vec<String> = Vec::new();
    for s in &dataset.samples {
        if !actions.iter().any(|a| a == &s.action) {
            actions.push(s.action.clone());
        }
    }
    actions.sort();
    actions
}
