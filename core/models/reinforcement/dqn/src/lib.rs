pub mod agent;
pub mod config;
pub mod network;
pub mod params;
pub mod replay;
pub mod state_encoder;

#[cfg(target_arch = "wasm32")]
pub mod wasm;

#[cfg(test)]
mod tests;

pub use agent::DqnAgent;
pub use config::DqnConfig;
pub use network::{DenseLayerWeights, MlpNetwork};
pub use rl_shared::RlAgent;
pub use state_encoder::DqnStateEncoder;
