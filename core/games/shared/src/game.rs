use crate::audio::AudioCue;
use crate::controls::ControlDescriptor;
use crate::events::GameEvent;
use crate::observations::ObservationMap;
use crate::render::RenderCommand;
use crate::settings::{CoreSettings, SettingDescriptor, SettingValue};
use crate::status::GameStatus;
use crate::units::{Seconds, Viewport, WorldSize};

/// Core trait every game implementation exposes to `shared` (for both Rust & WASM/JS).
pub trait GameEngine {
    /// Unique identifier for the game (e.g. "t-rex").
    fn id(&self) -> &'static str;

    /// Logical world dimensions in standard units (meters).
    fn world_size(&self) -> WorldSize;

    /// Current lifecycle status.
    fn status(&self) -> GameStatus;

    /// Starts the game from waiting state (or resumes if paused).
    fn start(&mut self);

    /// Pauses active gameplay.
    fn pause(&mut self);

    /// Resumes paused gameplay.
    fn resume(&mut self);

    /// Resets and immediately restarts a fresh episode/run.
    fn restart(&mut self);

    /// Advances simulation by `dt` seconds in standard units (never renders).
    fn step(&mut self, dt: Seconds);

    /// Returns raw observation features as named entries.
    fn observations(&self) -> ObservationMap;

    /// Returns ordered numeric feature keys matching `observation_vector()`.
    fn observation_keys(&self) -> &'static [&'static str];

    /// Returns fast packed numeric features for RL/ML inference.
    fn observation_vector(&self) -> Vec<f32>;

    /// Drains discrete events emitted since the previous drain.
    fn drain_events(&mut self) -> Vec<GameEvent>;

    /// Drains pending audio cues (empty when sound setting is disabled).
    fn drain_audio(&mut self) -> Vec<AudioCue>;

    /// Returns descriptors for all settings (core + game-specific).
    fn settings_schema(&self) -> Vec<SettingDescriptor>;

    /// Reads a setting value by key.
    fn get_setting(&self, key: &str) -> Option<SettingValue>;

    /// Applies a setting value by key.
    fn set_setting(&mut self, key: &str, value: SettingValue) -> Result<(), String>;

    /// Direct read of core settings (rendering, sound, speed).
    fn core_settings(&self) -> &CoreSettings;

    /// Returns descriptors for all supported controls.
    fn controls_schema(&self) -> Vec<ControlDescriptor>;

    /// Returns currently valid control names for the active state.
    fn valid_controls(&self) -> Vec<&'static str>;

    /// Dispatches a named control action (`active` indicates press vs release).
    fn dispatch_control(&mut self, name: &str, active: bool) -> Result<(), String>;

    /// Builds screen-space render commands using the given viewport and DPI flag.
    /// Only invoked when `core_settings().rendering` is `true`.
    fn build_render_commands(&mut self, viewport: &Viewport, is_hdpi: bool) -> Vec<RenderCommand>;
}

/// Maximum fixed substep (1/60s) used during time-scaled playback to preserve 1x physics.
pub const FIXED_SUBSTEP: Seconds = 1.0 / 60.0;

/// Advances `game` by `dt * core_settings().speed` using fixed sub-steps so jump arcs,
/// gravity, animations, timers, and collisions remain identical to 1x simulation.
pub fn step_time_scaled(game: &mut dyn GameEngine, dt: Seconds) {
    const EPS: f64 = 1e-6;
    let clamped = dt.clamp(0.0, 0.1);
    let scale = game.core_settings().speed.clamp(0.1, 10.0);
    let mut remaining = clamped * scale;
    while remaining > EPS {
        let slice = if remaining <= FIXED_SUBSTEP + EPS { remaining } else { FIXED_SUBSTEP };
        game.step(slice);
        remaining -= slice;
        if !matches!(game.status(), GameStatus::Playing | GameStatus::Waiting) {
            break;
        }
    }
}
