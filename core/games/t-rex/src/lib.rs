pub mod collision;
pub mod constants;
pub mod controls;
pub mod dino;
pub mod dino_anim;
pub mod engine_impl;
pub mod game;
pub mod horizon;
pub mod night_mode;
pub mod observations;
pub mod obstacle;
pub mod obstacle_types;
pub mod render;
pub mod render_hud;
pub mod score;
pub mod settings;
pub mod world_step;

#[cfg(target_arch = "wasm32")]
pub mod wasm;

#[cfg(test)]
mod tests;

pub use game::TrexGame;
pub use game_shared::GameEngine;
pub use settings::TrexSettings;
