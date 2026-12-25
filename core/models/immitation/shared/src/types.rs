use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

/// Named feature map matching `game-shared` observations & derived features.
pub type FeatureMap = BTreeMap<String, FeatureValue>;

/// Heterogeneous feature value produced by games (numeric, boolean, or categorical text).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum FeatureValue {
    Bool(bool),
    Number(f64),
    Text(String),
}

impl FeatureValue {
    pub fn as_f64(&self) -> f64 {
        match self {
            Self::Number(n) if n.is_finite() => *n,
            Self::Number(_) => 0.0,
            Self::Bool(b) => if *b { 1.0 } else { 0.0 },
            Self::Text(s) => s.trim().parse::<f64>().ok().filter(|n| n.is_finite()).unwrap_or(0.0),
        }
    }

    pub fn is_text(&self) -> bool {
        matches!(self, Self::Text(_))
    }

    pub fn as_text(&self) -> Option<&str> {
        match self {
            Self::Text(s) => Some(s.as_str()),
            _ => None,
        }
    }
}

/// Single supervised gameplay demonstration sample: feature observation -> target action.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Sample {
    pub features: FeatureMap,
    #[serde(alias = "label", alias = "target")]
    pub action: String,
}

/// Supervised dataset for training imitation-learning classifiers.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Dataset {
    #[serde(default)]
    pub features: Vec<String>,
    #[serde(default, alias = "rows")]
    pub samples: Vec<Sample>,
}

impl Dataset {
    /// Creates a dataset from named feature samples, inferring sorted feature names if empty.
    pub fn from_samples(features: Vec<String>, samples: Vec<Sample>) -> Self {
        let resolved_features = if !features.is_empty() {
            features
        } else {
            infer_feature_names(&samples)
        };
        Self {
            features: resolved_features,
            samples,
        }
    }

    /// Creates a numeric dataset from feature names, feature matrix rows, and action labels.
    pub fn from_matrix(
        features: Vec<String>,
        x: Vec<Vec<f64>>,
        y: Vec<String>,
    ) -> Result<Self, String> {
        if x.len() != y.len() {
            return Err("Feature matrix and label vector length mismatch".into());
        }
        let mut samples = Vec::with_capacity(x.len());
        for (row, action) in x.into_iter().zip(y.into_iter()) {
            if row.len() != features.len() {
                return Err(format!(
                    "Row length {} does not match feature count {}",
                    row.len(),
                    features.len()
                ));
            }
            let mut map = FeatureMap::new();
            for (name, val) in features.iter().zip(row.into_iter()) {
                map.insert(name.clone(), FeatureValue::Number(if val.is_finite() { val } else { 0.0 }));
            }
            samples.push(Sample { features: map, action });
        }
        Ok(Self { features, samples })
    }

    /// Parses a CSV string into a `Dataset`.
    ///
    /// Defaults to `"action"` (or `"label"` / `"target"` / last column) as the target column.
    pub fn from_csv(
        raw_csv: &str,
        target_col: Option<&str>,
        feature_cols: Option<&[String]>,
    ) -> Result<Self, String> {
        let mut lines = raw_csv
            .lines()
            .map(str::trim)
            .filter(|line| !line.is_empty());

        let header_line = lines.next().ok_or_else(|| "CSV dataset is empty".to_string())?;
        let headers = split_csv_line(header_line);
        if headers.len() < 2 {
            return Err("CSV must contain at least one feature column and one action column".into());
        }

        let target_idx = if let Some(col) = target_col {
            headers
                .iter()
                .position(|h| h == col)
                .ok_or_else(|| format!("Target column '{col}' not found in CSV header"))?
        } else {
            headers
                .iter()
                .position(|h| matches!(h.as_str(), "action" | "label" | "target"))
                .unwrap_or(headers.len() - 1)
        };

        let selected_indices: Vec<usize> = if let Some(cols) = feature_cols {
            let mut idxs = Vec::with_capacity(cols.len());
            for col in cols {
                if let Some(pos) = headers.iter().position(|h| h == col && h != &headers[target_idx])
                {
                    idxs.push(pos);
                }
            }
            if idxs.is_empty() {
                return Err("None of the requested feature columns exist in CSV".into());
            }
            idxs
        } else {
            (0..headers.len()).filter(|&i| i != target_idx).collect()
        };

        let features: Vec<String> = selected_indices
            .iter()
            .map(|&i| headers[i].clone())
            .collect();

        let mut samples = Vec::new();
        for line in lines {
            let cells = split_csv_line(line);
            if cells.len() != headers.len() {
                continue;
            }
            let action = cells[target_idx].trim().to_string();
            if action.is_empty() {
                continue;
            }
            let mut map = FeatureMap::new();
            for &idx in &selected_indices {
                let raw = cells[idx].trim();
                map.insert(headers[idx].clone(), parse_cell_value(raw));
            }
            samples.push(Sample { features: map, action });
        }

        if samples.is_empty() {
            return Err("CSV contains no valid data rows".into());
        }

        Ok(Self { features, samples })
    }

    /// Parses JSON input accepting either `{ features?, samples|rows }`, `{ features, x, y }`,
    /// or a flat JSON array of `Sample` objects / flat row objects with an `action` field.
    pub fn from_json_str(raw: &str) -> Result<Self, String> {
        let val: Value =
            serde_json::from_str(raw).map_err(|e| format!("Invalid dataset JSON: {e}"))?;
        Self::from_json_value(&val)
    }

    pub fn from_json_value(val: &Value) -> Result<Self, String> {
        if let Some(arr) = val.as_array() {
            return parse_sample_array(arr, Vec::new());
        }
        let obj = val
            .as_object()
            .ok_or_else(|| "Dataset must be a JSON object or array of samples".to_string())?;

        // Matrix form: { features: [...], x: [[...]], y: [...] }
        if let (Some(x_val), Some(y_val)) = (obj.get("x"), obj.get("y")) {
            let features: Vec<String> = obj
                .get("features")
                .and_then(Value::as_array)
                .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect())
                .unwrap_or_default();
            let x: Vec<Vec<f64>> = serde_json::from_value(x_val.clone())
                .map_err(|e| format!("Invalid 'x' matrix: {e}"))?;
            let y: Vec<String> = serde_json::from_value(y_val.clone())
                .map_err(|e| format!("Invalid 'y' labels: {e}"))?;
            let feats = if features.is_empty() && !x.is_empty() {
                (0..x[0].len()).map(|i| format!("f{i}")).collect()
            } else {
                features
            };
            return Self::from_matrix(feats, x, y);
        }

        let features: Vec<String> = obj
            .get("features")
            .and_then(Value::as_array)
            .map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect())
            .unwrap_or_default();

        let rows_arr = obj
            .get("samples")
            .or_else(|| obj.get("rows"))
            .and_then(Value::as_array)
            .ok_or_else(|| "Dataset JSON missing 'samples' or 'rows' array".to_string())?;

        parse_sample_array(rows_arr, features)
    }
}

fn parse_sample_array(arr: &[Value], declared_features: Vec<String>) -> Result<Dataset, String> {
    let mut samples = Vec::with_capacity(arr.len());
    for item in arr {
        let Some(obj) = item.as_object() else {
            return Err("Each dataset sample must be a JSON object".into());
        };
        let action = obj
            .get("action")
            .or_else(|| obj.get("label"))
            .or_else(|| obj.get("target"))
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| "Sample is missing a non-empty 'action' field".to_string())?
            .to_string();

        let mut features = FeatureMap::new();
        if let Some(feat_obj) = obj.get("features").and_then(Value::as_object) {
            for (k, v) in feat_obj {
                if let Some(fv) = json_to_feature_value(v) {
                    features.insert(k.clone(), fv);
                }
            }
        } else {
            for (k, v) in obj {
                if matches!(k.as_str(), "action" | "label" | "target") {
                    continue;
                }
                if let Some(fv) = json_to_feature_value(v) {
                    features.insert(k.clone(), fv);
                }
            }
        }
        samples.push(Sample { features, action });
    }
    Ok(Dataset::from_samples(declared_features, samples))
}

pub fn json_to_feature_value(v: &Value) -> Option<FeatureValue> {
    match v {
        Value::Bool(b) => Some(FeatureValue::Bool(*b)),
        Value::Number(n) => n.as_f64().map(|f| FeatureValue::Number(if f.is_finite() { f } else { 0.0 })),
        Value::String(s) => Some(FeatureValue::Text(s.clone())),
        _ => None,
    }
}

fn infer_feature_names(samples: &[Sample]) -> Vec<String> {
    let mut names = std::collections::BTreeSet::new();
    for s in samples {
        for k in s.features.keys() {
            names.insert(k.clone());
        }
    }
    names.into_iter().collect()
}

fn parse_cell_value(raw: &str) -> FeatureValue {
    if raw.eq_ignore_ascii_case("true") {
        return FeatureValue::Bool(true);
    }
    if raw.eq_ignore_ascii_case("false") {
        return FeatureValue::Bool(false);
    }
    if let Ok(n) = raw.parse::<f64>() {
        if n.is_finite() {
            return FeatureValue::Number(n);
        }
    }
    FeatureValue::Text(raw.to_string())
}

fn split_csv_line(line: &str) -> Vec<String> {
    let mut cells = Vec::new();
    let mut cur = String::new();
    let mut in_quotes = false;
    let mut chars = line.chars().peekable();

    while let Some(c) = chars.next() {
        if in_quotes {
            if c == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    cur.push('"');
                } else {
                    in_quotes = false;
                }
            } else {
                cur.push(c);
            }
        } else if c == '"' {
            in_quotes = true;
        } else if c == ',' {
            cells.push(std::mem::take(&mut cur));
        } else {
            cur.push(c);
        }
    }
    cells.push(cur);
    cells
}

/// Detailed prediction output supporting both action selection and visualizer highlighting.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Prediction {
    pub action: String,
    pub probabilities: BTreeMap<String, f64>,
    #[serde(default)]
    pub path: Vec<usize>,
}

/// Standardized training metrics returned by `ImitationModel::fit`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrainMetrics {
    pub accuracy: f64,
    pub samples: usize,
    pub classes: Vec<String>,
    pub features: Vec<String>,
    #[serde(default)]
    pub extra: Value,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum ParamValue {
    Bool(bool),
    Number(f64),
    Text(String),
    StringList(Vec<String>),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ParamKind {
    Bool,
    Number,
    Text,
    StringList,
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct ParamDescriptor {
    pub key: &'static str,
    pub kind: ParamKind,
    pub label: &'static str,
}
