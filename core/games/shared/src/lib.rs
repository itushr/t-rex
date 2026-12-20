pub mod audio;
pub mod controls;
pub mod derived;
pub mod events;
pub mod game;
pub mod observations;
pub mod render;
pub mod reward;
pub mod rng;
pub mod settings;
pub mod status;
pub mod units;

#[cfg(target_arch = "wasm32")]
pub mod wasm;

#[cfg(test)]
mod tests;

pub use audio::{AudioCue, AudioQueue};
pub use controls::{ControlDescriptor, ControlKind};
pub use derived::{DerivedContext, ast::Value as DerivedValue, pipeline::DerivedPipeline};
pub use events::{EventField, EventQueue, EventValue, GameEvent};
pub use game::{FIXED_SUBSTEP, GameEngine, step_time_scaled};
pub use observations::{ObservationEntry, ObservationMap, ObservationValue};
pub use render::{RenderCommand, RenderTarget, SpriteScale, SpriteSource};
pub use reward::{RewardPolicy, RewardTracker};
pub use rng::GameRng;
pub use settings::{
    CORE_SETTING_DESCRIPTORS, CoreSettings, SettingDescriptor, SettingKind, SettingValue,
};
pub use status::GameStatus;
pub use units::{Meters, ScreenRect, Seconds, Viewport, WorldRect, WorldSize};
