pub mod encoder;
pub mod metrics;
pub mod model;
pub mod rng;
pub mod types;

#[cfg(target_arch = "wasm32")]
pub mod wasm;

#[cfg(test)]
mod tests;

pub use encoder::{EncodedDataset, FeatureEncoder};
pub use metrics::{accuracy_score, class_distribution, entropy, gini_impurity, round4};
pub use model::ImitationModel;
pub use rng::ImitationRng;
pub use types::{
    Dataset, FeatureMap, FeatureValue, ParamDescriptor, ParamKind, ParamValue, Prediction, Sample,
    TrainMetrics,
};
