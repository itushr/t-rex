use std::collections::{BTreeMap, BTreeSet};

use millwright::prelude::{Dataset, Frame};

use super::MlError;

#[derive(Debug, Clone)]
pub struct PreparedDataset {
    pub dataset: Dataset,
    pub features: Vec<String>,
    pub numeric_features: Vec<String>,
    pub categorical_features: Vec<String>,
    pub categories: BTreeMap<String, Vec<String>>,
    pub actions: Vec<String>,
    pub samples_count: usize,
}

enum FeatureEncoding {
    Numeric {
        name: String,
        values: Vec<f64>,
    },
    Categorical {
        name: String,
        categories: Vec<String>,
        raw_values: Vec<String>,
    },
}

fn parse_numeric_or_bool(raw: &str) -> Option<f64> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Some(0.0);
    }
    if trimmed.eq_ignore_ascii_case("true") {
        return Some(1.0);
    }
    if trimmed.eq_ignore_ascii_case("false") {
        return Some(0.0);
    }
    let parsed: f64 = trimmed.parse().ok()?;
    parsed.is_finite().then_some(parsed)
}

/// Parses CSV bytes into a game-independent Millwright Dataset,
/// automatically numeric-parsing or one-hot encoding feature columns.
pub fn prepare_dataset_from_csv(csv_bytes: &[u8]) -> Result<PreparedDataset, MlError> {
    let mut reader = csv::ReaderBuilder::new()
        .trim(csv::Trim::All)
        .from_reader(csv_bytes);

    let headers: Vec<String> = reader
        .headers()
        .map_err(|e| MlError::Csv(e.to_string()))?
        .iter()
        .map(|h| h.trim().to_string())
        .collect();

    if headers.is_empty() {
        return Err(MlError::Validation("Dataset CSV header is empty".into()));
    }

    let target_idx = headers
        .iter()
        .position(|h| h.eq_ignore_ascii_case("action"))
        .ok_or_else(|| MlError::Validation("Target column 'action' not found in dataset".into()))?;

    let mut raw_rows: Vec<Vec<String>> = Vec::new();
    let mut raw_actions: Vec<String> = Vec::new();

    for record_res in reader.records() {
        let record = record_res.map_err(|e| MlError::Csv(e.to_string()))?;
        let action = record
            .get(target_idx)
            .unwrap_or("")
            .trim()
            .to_lowercase();
        if action.is_empty() {
            continue;
        }
        let cells: Vec<String> = (0..headers.len())
            .map(|idx| record.get(idx).unwrap_or("").trim().to_string())
            .collect();
        raw_actions.push(action);
        raw_rows.push(cells);
    }

    if raw_rows.len() < 2 {
        return Err(MlError::Validation(format!(
            "Insufficient samples ({}). Need at least 2 valid samples.",
            raw_rows.len()
        )));
    }

    let feature_indices: Vec<(usize, String)> = headers
        .into_iter()
        .enumerate()
        .filter(|(idx, name)| *idx != target_idx && !name.is_empty())
        .collect();

    if feature_indices.is_empty() {
        return Err(MlError::Validation(
            "Dataset must contain at least one feature column".into(),
        ));
    }

    let mut encodings = Vec::with_capacity(feature_indices.len());
    let mut numeric_features = Vec::new();
    let mut categorical_features = Vec::new();
    let mut categories_map = BTreeMap::new();

    for (col_idx, col_name) in feature_indices {
        let mut parsed_nums = Vec::with_capacity(raw_rows.len());
        let mut all_numeric = true;
        for row in &raw_rows {
            if let Some(val) = parse_numeric_or_bool(&row[col_idx]) {
                parsed_nums.push(val);
            } else {
                all_numeric = false;
                break;
            }
        }

        if all_numeric {
            numeric_features.push(col_name.clone());
            encodings.push(FeatureEncoding::Numeric {
                name: col_name,
                values: parsed_nums,
            });
        } else {
            let mut distinct = BTreeSet::new();
            let mut raw_values = Vec::with_capacity(raw_rows.len());
            for row in &raw_rows {
                let raw = row[col_idx].trim();
                let val = if raw.is_empty() {
                    "none".to_string()
                } else {
                    raw.to_string()
                };
                distinct.insert(val.clone());
                raw_values.push(val);
            }
            let cats: Vec<String> = distinct.into_iter().collect();
            categorical_features.push(col_name.clone());
            categories_map.insert(col_name.clone(), cats.clone());
            encodings.push(FeatureEncoding::Categorical {
                name: col_name,
                categories: cats,
                raw_values,
            });
        }
    }

    let mut encoded_feature_names = Vec::new();
    for enc in &encodings {
        match enc {
            FeatureEncoding::Numeric { name, .. } => encoded_feature_names.push(name.clone()),
            FeatureEncoding::Categorical {
                name, categories, ..
            } => {
                for cat in categories {
                    encoded_feature_names.push(format!("{name}_{cat}"));
                }
            }
        }
    }

    let samples_count = raw_rows.len();
    let mut matrix_rows = Vec::with_capacity(samples_count);
    for row_idx in 0..samples_count {
        let mut row_vec = Vec::with_capacity(encoded_feature_names.len());
        for enc in &encodings {
            match enc {
                FeatureEncoding::Numeric { values, .. } => {
                    row_vec.push(values[row_idx]);
                }
                FeatureEncoding::Categorical {
                    categories,
                    raw_values,
                    ..
                } => {
                    let current = &raw_values[row_idx];
                    for cat in categories {
                        row_vec.push(if current == cat { 1.0 } else { 0.0 });
                    }
                }
            }
        }
        matrix_rows.push(row_vec);
    }

    let action_set: BTreeSet<String> = raw_actions.iter().cloned().collect();
    let actions: Vec<String> = action_set.into_iter().collect();
    let action_to_idx: BTreeMap<&str, f64> = actions
        .iter()
        .enumerate()
        .map(|(i, act)| (act.as_str(), i as f64))
        .collect();

    let y_targets: Vec<f64> = raw_actions
        .iter()
        .map(|act| action_to_idx[act.as_str()])
        .collect();

    let frame = Frame::from_rows(matrix_rows, encoded_feature_names.clone())?;
    let dataset = Dataset::new(frame, y_targets)?;

    Ok(PreparedDataset {
        dataset,
        features: encoded_feature_names,
        numeric_features,
        categorical_features,
        categories: categories_map,
        actions,
        samples_count,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prepares_mixed_numeric_and_categorical_csv() {
        let csv = b"speed,obstacle1_type,jumping,action\n6,CACTUS_SMALL,false,NONE\n7.5,PTERODACTYL,true,Jump\n";
        let prepared = prepare_dataset_from_csv(csv).unwrap();

        assert_eq!(prepared.samples_count, 2);
        assert_eq!(
            prepared.features,
            vec![
                "speed",
                "obstacle1_type_CACTUS_SMALL",
                "obstacle1_type_PTERODACTYL",
                "jumping"
            ]
        );
        assert_eq!(prepared.numeric_features, vec!["speed", "jumping"]);
        assert_eq!(prepared.categorical_features, vec!["obstacle1_type"]);
        assert_eq!(prepared.actions, vec!["jump", "none"]);
        assert_eq!(prepared.dataset.target(), &[1.0, 0.0]);
    }
}
