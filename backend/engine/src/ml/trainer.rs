use std::collections::BTreeMap;

use onnx_export_rs::graph_builder::{make_value_info, Dimension};
use onnx_export_rs::proto::ModelProto;
use prost::Message;

use super::dataset::PreparedDataset;
use super::MlError;

#[derive(Debug, Clone, Default)]
pub struct TrainHyperparams {
    pub max_depth: Option<u16>,
    pub min_samples_leaf: Option<usize>,
    pub min_samples_split: Option<usize>,
}

#[derive(Debug, Clone)]
pub struct TrainedArtifact {
    pub model_type: String,
    pub onnx_bytes: Vec<u8>,
    pub accuracy: f64,
    pub samples: usize,
    pub features: Vec<String>,
    pub numeric_features: Vec<String>,
    pub categorical_features: Vec<String>,
    pub categories: BTreeMap<String, Vec<String>>,
    pub actions: Vec<String>,
}

/// Model-specific, game-independent training contract built on Millwright.
pub trait ModelTrainer: Send + Sync {
    fn model_type(&self) -> &'static str;
    fn train(
        &self,
        dataset: &PreparedDataset,
        params: &TrainHyperparams,
    ) -> Result<TrainedArtifact, MlError>;
}

/// Computes percentage training accuracy rounded to 2 decimal places.
pub fn classification_accuracy(y_true: &[f64], y_pred: &[f64]) -> f64 {
    if y_true.is_empty() || y_true.len() != y_pred.len() {
        return 0.0;
    }
    let correct = y_true
        .iter()
        .zip(y_pred.iter())
        .filter(|(a, b)| (*a - *b).abs() < 1e-6)
        .count();
    let pct = (correct as f64 / y_true.len() as f64) * 100.0;
    (pct * 100.0).round() / 100.0
}

/// Ensures graph input width matches full encoded feature count and encodes ModelProto to ONNX bytes.
pub fn encode_onnx_proto(
    proto: &mut ModelProto,
    feature_count: usize,
) -> Result<Vec<u8>, MlError> {
    if let Some(graph) = proto.graph.as_mut() {
        if let Some(input_vi) = graph.input.first_mut() {
            let input_name = input_vi.name.clone();
            *input_vi = make_value_info(
                &input_name,
                &[
                    Dimension::Symbolic("batch".into()),
                    Dimension::Fixed(feature_count.max(1)),
                ],
            );
        }
    }

    Ok(proto.encode_to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_rounded_classification_accuracy() {
        let acc = classification_accuracy(&[0.0, 1.0, 1.0, 0.0], &[0.0, 1.0, 0.0, 0.0]);
        assert_eq!(acc, 75.0);
    }
}
