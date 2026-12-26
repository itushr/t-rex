pub mod classifier;
pub mod config;
pub mod params;
pub mod tree;

#[cfg(target_arch = "wasm32")]
pub mod wasm;

#[cfg(test)]
mod tests;

pub use classifier::DecisionTreeClassifier;
pub use config::{ClassWeight, Criterion, DecisionTreeConfig};
pub use immitation_shared::ImitationModel;
pub use tree::{BuiltTree, DecisionNode, build_cart_tree, build_cart_tree_with_options};
