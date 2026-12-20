use crate::constants::{DEFAULT_SPEED, WORLD_HEIGHT, WORLD_WIDTH};
use crate::controls::{apply_control, controls_schema, valid_controls};
use crate::dino::DinoAnimStatus;
use crate::game::TrexGame;
use crate::observations::{NUMERIC_OBS_KEYS, build_observation_vector, build_observations};
use crate::render::build_trex_render;
use crate::settings::TrexSettings;
use game_shared::{
    AudioCue, ControlDescriptor, CoreSettings, GameEngine, GameEvent, GameStatus, ObservationMap,
    RenderCommand, Seconds, SettingDescriptor, SettingValue, Viewport, WorldSize,
};

impl GameEngine for TrexGame {
    fn id(&self) -> &'static str { "t-rex" }
    fn world_size(&self) -> WorldSize { WorldSize { width: WORLD_WIDTH, height: WORLD_HEIGHT } }
    fn status(&self) -> GameStatus { self.status }

    fn start(&mut self) {
        if self.status == GameStatus::GameOver { self.restart(); return; }
        if self.status == GameStatus::Paused { self.resume(); return; }
        if self.status == GameStatus::Waiting {
            self.status = GameStatus::Playing;
            self.dino.set_status(DinoAnimStatus::Running);
            self.events.push(GameEvent::new("started", 1.0));
        }
    }

    fn pause(&mut self) {
        if self.status == GameStatus::Playing {
            self.status = GameStatus::Paused;
            if self.settings.core.sound { self.audio.stop("reached"); }
            self.events.push(GameEvent::new("paused", 1.0));
        }
    }

    fn resume(&mut self) {
        if self.status == GameStatus::Paused {
            self.status = GameStatus::Playing;
            let st = if self.dino.jumping { DinoAnimStatus::Jumping } else { DinoAnimStatus::Running };
            self.dino.set_status(st);
            self.events.push(GameEvent::new("resumed", 1.0));
        }
    }

    fn restart(&mut self) {
        self.status = GameStatus::Playing;
        self.running_time = 0.0;
        self.distance_ran = 0.0;
        self.current_speed = DEFAULT_SPEED;
        self.inverted = false;
        self.invert_timer = 0.0;
        self.last_invert_score = 0;
        self.obstacles.clear();
        self.obstacle_history.clear();
        self.dino.reset();
        self.meter.reset();
        self.horizon.reset(&mut self.rng);
        if self.settings.core.sound { self.audio.stop("reached"); self.audio.play("press"); }
        self.events.push(GameEvent::new("restarted", 1.0));
    }

    fn step(&mut self, dt: Seconds) {
        let clamped = dt.clamp(0.0, 0.1);
        match self.status {
            GameStatus::Playing => self.step_playing(clamped),
            GameStatus::Waiting if self.settings.core.rendering => self.dino.update_anim(clamped),
            _ => {}
        }
    }

    fn observations(&self) -> ObservationMap {
        build_observations(
            &self.dino, &self.obstacles, self.current_speed, self.distance_ran,
            self.meter.current_score, self.meter.high_score, self.status == GameStatus::GameOver,
        )
    }
    fn observation_keys(&self) -> &'static [&'static str] { &NUMERIC_OBS_KEYS }
    fn observation_vector(&self) -> Vec<f32> {
        build_observation_vector(
            &self.dino, &self.obstacles, self.current_speed, self.distance_ran,
            self.meter.current_score, self.meter.high_score, self.status == GameStatus::GameOver,
        )
    }
    fn drain_events(&mut self) -> Vec<GameEvent> { self.events.drain() }
    fn drain_audio(&mut self) -> Vec<AudioCue> { self.audio.drain() }
    fn settings_schema(&self) -> Vec<SettingDescriptor> { TrexSettings::schema() }
    fn get_setting(&self, key: &str) -> Option<SettingValue> { self.settings.get(key) }
    fn set_setting(&mut self, key: &str, v: SettingValue) -> Result<(), String> { self.settings.set(key, v) }
    fn core_settings(&self) -> &CoreSettings { &self.settings.core }
    fn controls_schema(&self) -> Vec<ControlDescriptor> { controls_schema() }
    fn valid_controls(&self) -> Vec<&'static str> { valid_controls(self) }
    fn dispatch_control(&mut self, name: &str, active: bool) -> Result<(), String> { apply_control(self, name, active) }

    fn build_render_commands(&mut self, vp: &Viewport, is_hdpi: bool) -> Vec<RenderCommand> {
        build_trex_render(&self.dino, &self.obstacles, &self.horizon, &self.meter, self.status == GameStatus::GameOver, self.inverted, vp, is_hdpi)
    }
}
