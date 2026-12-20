pub mod decision_tree;

use crate::ml::trainer::ModelTrainer;
use crate::ml::MlError;

use decision_tree::DecisionTreeTrainer;

/// Resolves a normalized model identifier to a Millwright trainer implementation.
pub fn resolve_trainer(raw_model_type: &str) -> Result<Box<dyn ModelTrainer>, MlError> {
    let normalized = raw_model_type
        .trim()
        .to_lowercase()
        .replace('-', "_")
        .replace(' ', "_");
    let compact = normalized.replace('_', "");

    match compact.as_str() {
        "decisiontree" | "dt" => Ok(Box::new(DecisionTreeTrainer)),
        _ => Err(MlError::UnsupportedModel(format!(
            "Training for model '{}' is not implemented in engine",
            raw_model_type
        ))),
    }
}
