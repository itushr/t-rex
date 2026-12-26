pub mod classifier;
pub mod config;
pub mod params;

#[cfg(target_arch = "wasm32")]
pub mod wasm;

#[cfg(test)]
mod tests;

pub use classifier::RandomForestClassifier;
pub use config::{MaxFeatures, RandomForestConfig};
pub use decision_tree::{ClassWeight, Criterion, DecisionNode};
pub use immitation_shared::ImitationModel;
