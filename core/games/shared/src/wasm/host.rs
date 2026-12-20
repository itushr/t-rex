use crate::derived::DerivedContext;
use crate::game::{GameEngine, step_time_scaled};
use crate::render::RenderTarget;
use crate::reward::RewardTracker;
use crate::status::GameStatus;
use crate::wasm::audio::AudioPlayer;
use crate::wasm::canvas::Canvas2dRenderer;
use crate::wasm::events::JsEventBus;
use std::cell::RefCell;
use std::rc::Rc;
use wasm_bindgen::closure::Closure;
use wasm_bindgen::JsValue;

pub type SharedHost = Rc<RefCell<WasmHost>>;

/// Holds runtime state for one WASM game instance and its JS closure handles.
pub struct WasmHost {
    pub game: Box<dyn GameEngine>,
    pub derived: DerivedContext,
    pub rewards: RewardTracker,
    pub renderer: Canvas2dRenderer,
    pub audio: AudioPlayer,
    pub events: JsEventBus,
    pub c0: Vec<Closure<dyn FnMut() -> JsValue>>,
    pub c1: Vec<Closure<dyn FnMut(JsValue) -> JsValue>>,
    pub c2: Vec<Closure<dyn FnMut(JsValue, JsValue) -> JsValue>>,
}

impl WasmHost {
    pub fn new(game: Box<dyn GameEngine>) -> SharedHost {
        Rc::new(RefCell::new(Self {
            game,
            derived: DerivedContext::default(),
            rewards: RewardTracker::default(),
            renderer: Canvas2dRenderer::default(),
            audio: AudioPlayer::default(),
            events: JsEventBus::default(),
            c0: Vec::new(),
            c1: Vec::new(),
            c2: Vec::new(),
        }))
    }

    /// Drains queued events, evaluates event rewards, emits to JS, and processes audio cues.
    pub fn flush_side_effects(&mut self) {
        let events = self.game.drain_events();
        if events.iter().any(|e| e.name == "started" || e.name == "restarted") {
            self.rewards.reset();
        }
        if !self.rewards.policy.is_empty() && !events.is_empty() {
            let env = self.derived.build_env(&self.game.observations());
            let pts = self.rewards.policy.eval_events(&events, &env);
            self.rewards.add(pts);
        }
        self.events.emit(&events);
        let cues = self.game.drain_audio();
        if self.game.core_settings().sound && !cues.is_empty() {
            self.audio.process(&cues);
        }
    }

    /// Renders the current frame if `settings.rendering` is true and a canvas is attached.
    pub fn render_if_enabled(&mut self) {
        if !self.game.core_settings().rendering || !self.renderer.is_attached() {
            return;
        }
        let vp = self.renderer.viewport(self.game.world_size());
        let hdpi = self.renderer.is_hdpi();
        let cmds = self.game.build_render_commands(&vp, hdpi);
        self.renderer.execute(&cmds);
    }

    /// Advances simulation by time-scaled `dt_ms`, evaluates rewards, flushes side effects, renders.
    pub fn step_ms(&mut self, dt_ms: f64) {
        let was_playing = self.game.status() == GameStatus::Playing;
        step_time_scaled(self.game.as_mut(), (dt_ms / 1000.0).max(0.0));
        self.flush_side_effects();
        if was_playing && !self.rewards.policy.is_empty() {
            let env = self.derived.build_env(&self.game.observations());
            let cond_pts = self.rewards.policy.eval_conditions(&env);
            self.rewards.add(cond_pts);
        }
        if was_playing {
            self.rewards.finish_step();
        }
        self.render_if_enabled();
    }

    pub fn destroy(&mut self) {
        self.events.clear();
        self.c0.clear();
        self.c1.clear();
        self.c2.clear();
    }
}
