pub mod agent;
pub mod nstep;
pub mod rng;
pub mod types;

#[cfg(target_arch = "wasm32")]
pub mod wasm;

#[cfg(test)]
mod tests;

pub use agent::RlAgent;
pub use nstep::{NStepBuffer, round4};
pub use rng::RlRng;
pub use types::{ExplorationConfig, ParamDescriptor, ParamKind, ParamValue, Transition};
