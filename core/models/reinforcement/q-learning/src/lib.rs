pub mod agent;
pub mod config;
pub mod params;
pub mod table;

#[cfg(target_arch = "wasm32")]
pub mod wasm;

#[cfg(test)]
mod tests;

pub use agent::QLearningAgent;
pub use config::QConfig;
pub use rl_shared::RlAgent;
pub use table::QTable;
