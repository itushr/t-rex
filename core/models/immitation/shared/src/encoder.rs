use crate::types::{Dataset, FeatureMap, FeatureValue};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

/// Deterministic feature encoder transforming heterogeneous game observations
/// (numbers, booleans, categorical strings) into a packed `f64` vector.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct FeatureEncoder {
    /// Original raw input feature names in order.
    pub raw_features: Vec<String>,
    /// Raw features treated as numeric / boolean.
    pub numeric_features: Vec<String>,
    /// Raw features treated as categorical (one-hot expanded).
    pub categorical_features: Vec<String>,
    /// Sorted category vocabularies for each categorical feature.
    pub categories: BTreeMap<String, Vec<String>>,
    /// Final encoded numeric column names (numeric columns followed by `feat==cat` columns).
    pub encoded_features: Vec<String>,
}

/// Encoded tabular matrix ready for fast tree/linear/neural training.
#[derive(Debug, Clone)]
pub struct EncodedDataset {
    pub encoder: FeatureEncoder,
    pub classes: Vec<String>,
    /// Row-major encoded feature matrix (`samples x num_encoded_features`).
    pub x: Vec<Vec<f64>>,
    /// Class index per sample into `classes`.
    pub y: Vec<usize>,
}

impl FeatureEncoder {
    /// Fits a `FeatureEncoder` to a `Dataset` and encodes all samples into numeric rows + class indices.
    pub fn fit_transform(dataset: &Dataset) -> Result<EncodedDataset, String> {
        if dataset.samples.is_empty() {
            return Err("Cannot fit model on an empty dataset".into());
        }

        let raw_features: Vec<String> = if !dataset.features.is_empty() {
            dataset.features.clone()
        } else {
            let mut set = BTreeSet::new();
            for s in &dataset.samples {
                for k in s.features.keys() {
                    set.insert(k.clone());
                }
            }
            set.into_iter().collect()
        };

        if raw_features.is_empty() {
            return Err("Dataset contains no feature columns".into());
        }

        let mut numeric_features = Vec::new();
        let mut categorical_features = Vec::new();
        let mut categories: BTreeMap<String, Vec<String>> = BTreeMap::new();

        for feat in &raw_features {
            let has_text = dataset
                .samples
                .iter()
                .any(|s| s.features.get(feat).is_some_and(FeatureValue::is_text));

            if has_text {
                let mut cats = BTreeSet::new();
                for s in &dataset.samples {
                    if let Some(v) = s.features.get(feat) {
                        match v {
                            FeatureValue::Text(t) => {
                                cats.insert(t.clone());
                            }
                            FeatureValue::Bool(b) => {
                                cats.insert(b.to_string());
                            }
                            FeatureValue::Number(n) => {
                                cats.insert(format!("{n}"));
                            }
                        }
                    }
                }
                categorical_features.push(feat.clone());
                categories.insert(feat.clone(), cats.into_iter().collect());
            } else {
                numeric_features.push(feat.clone());
            }
        }

        let mut encoded_features = Vec::with_capacity(
            numeric_features.len()
                + categories.values().map(Vec::len).sum::<usize>(),
        );
        for f in &numeric_features {
            encoded_features.push(f.clone());
        }
        for f in &categorical_features {
            if let Some(cats) = categories.get(f) {
                for c in cats {
                    encoded_features.push(format!("{f}=={c}"));
                }
            }
        }

        if encoded_features.is_empty() {
            return Err("Encoder produced zero usable features".into());
        }

        let encoder = Self {
            raw_features,
            numeric_features,
            categorical_features,
            categories,
            encoded_features,
        };

        let mut class_set = BTreeSet::new();
        for s in &dataset.samples {
            let act = s.action.trim();
            if act.is_empty() {
                return Err("Dataset contains a sample with an empty action label".into());
            }
            class_set.insert(act.to_string());
        }
        let classes: Vec<String> = class_set.into_iter().collect();
        let class_index: BTreeMap<&str, usize> = classes
            .iter()
            .enumerate()
            .map(|(idx, name)| (name.as_str(), idx))
            .collect();

        let mut x = Vec::with_capacity(dataset.samples.len());
        let mut y = Vec::with_capacity(dataset.samples.len());
        for sample in &dataset.samples {
            x.push(encoder.encode_map(&sample.features));
            let cls = *class_index
                .get(sample.action.trim())
                .ok_or_else(|| "Internal class index resolution error".to_string())?;
            y.push(cls);
        }

        Ok(EncodedDataset {
            encoder,
            classes,
            x,
            y,
        })
    }

    /// Encodes a named feature map into a packed `f64` vector matching `encoded_features`.
    pub fn encode_map(&self, map: &FeatureMap) -> Vec<f64> {
        let mut out = Vec::with_capacity(self.encoded_features.len());
        for feat in &self.numeric_features {
            let val = map.get(feat).map(FeatureValue::as_f64).unwrap_or(0.0);
            out.push(if val.is_finite() { val } else { 0.0 });
        }
        for feat in &self.categorical_features {
            let current = map.get(feat).map(|v| match v {
                FeatureValue::Text(s) => s.as_str().to_string(),
                FeatureValue::Bool(b) => b.to_string(),
                FeatureValue::Number(n) => format!("{n}"),
            });
            if let Some(cats) = self.categories.get(feat) {
                for cat in cats {
                    let hit = current.as_deref() == Some(cat.as_str());
                    out.push(if hit { 1.0 } else { 0.0 });
                }
            }
        }
        out
    }

    /// Adapts an already-ordered numeric vector to `encoded_features.len()`.
    ///
    /// If the input length matches `encoded_features.len()`, values are sanitized in-order;
    /// if it matches `raw_features.len()` and there are no categorical features, it maps directly.
    pub fn encode_vector(&self, vector: &[f64]) -> Vec<f64> {
        let target_len = self.encoded_features.len();
        let mut out = vec![0.0; target_len];
        for (dst, &src) in out.iter_mut().zip(vector.iter()) {
            *dst = if src.is_finite() { src } else { 0.0 };
        }
        out
    }

    pub fn num_encoded_features(&self) -> usize {
        self.encoded_features.len()
    }
}
