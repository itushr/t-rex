use crate::types::{
    Dataset, FeatureMap, ParamDescriptor, ParamValue, Prediction, TrainMetrics,
};
use serde_json::Value;

/// Core trait every imitation / supervised-learning classifier exposes to `immitation-shared`
/// (native Rust & WASM/JS).
pub trait ImitationModel {
    /// Canonical model identifier (e.g. `"decision_tree"`, `"random_forest"`).
    fn id(&self) -> &'static str;

    /// Class / action labels learned or configured for this model.
    fn actions(&self) -> &[String];

    /// Replaces the model's allowed action space.
    fn set_actions(&mut self, actions: Vec<String>);

    /// Ordered input feature names expected by this model.
    fn features(&self) -> &[String];

    /// Trains the model on a supervised gameplay dataset and returns training metrics.
    fn fit(&mut self, dataset: &Dataset) -> Result<TrainMetrics, String>;

    /// Predicts the best action for a named feature map, restricted to `valid_actions` if non-empty.
    fn predict(&self, features: &FeatureMap, valid_actions: &[String]) -> String;

    /// Predicts action along with class probabilities and decision path node IDs.
    fn predict_detail(&self, features: &FeatureMap, valid_actions: &[String]) -> Prediction;

    /// Fast-path prediction from an already-ordered numeric vector matching `features()`.
    fn predict_vector(&self, vector: &[f64], valid_actions: &[String]) -> String;

    /// Returns whether the model has been trained or loaded from a serialized artifact.
    fn is_fitted(&self) -> bool;

    /// Returns descriptors for all configurable hyperparameters.
    fn params_schema(&self) -> Vec<ParamDescriptor>;

    /// Reads a hyperparameter by key.
    fn get_param(&self, key: &str) -> Option<ParamValue>;

    /// Updates a hyperparameter by key.
    fn set_param(&mut self, key: &str, value: ParamValue) -> Result<(), String>;

    /// Returns visualizer/telemetry inspection snapshot as JSON.
    fn inspect_json(&self) -> Value;

    /// Serializes the trained model artifact (structure/weights + encoder metadata) as JSON.
    fn export_model_json(&self) -> Value;

    /// Imports a previously exported JSON model artifact.
    fn import_model_json(&mut self, json: &str) -> Result<(), String>;

    /// Clears trained state while retaining hyperparameters.
    fn reset(&mut self);
}
