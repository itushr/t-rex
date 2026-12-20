use crate::derived::DerivedContext;
use crate::game::{GameEngine, step_time_scaled};
use crate::render::RenderTarget;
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
    pub renderer: Canvas2dRenderer,
    pub audio: AudioPlayer,
    pub events: JsEventBus,
    pub c0: Vec<Closure<dyn FnMut() -> JsValue>>,
    pub c1: Vec<Closure<dyn FnMut(JsValue) -> JsValue>>,
    pub c2: Vec<Closure<dyn FnMut(JsValue, JsValue) -> JsValue>>,
}

impl WasmHost {
    /// Wraps a game implementation in a shared reference-counted runtime host.
    pub fn new(game: Box<dyn GameEngine>) -> SharedHost {
        Rc::new(RefCell::new(Self {
            game,
            derived: DerivedContext::default(),
            renderer: Canvas2dRenderer::default(),
            audio: AudioPlayer::default(),
            events: JsEventBus::default(),
            c0: Vec::new(),
            c1: Vec::new(),
            c2: Vec::new(),
        }))
    }

    /// Drains queued events and audio cues after a simulation step or lifecycle call.
    pub fn flush_side_effects(&mut self) {
        let events = self.game.drain_events();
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

    /// Advances simulation by time-scaled `dt_ms`, flushes events/audio, and renders if enabled.
    pub fn step_ms(&mut self, dt_ms: f64) {
        step_time_scaled(self.game.as_mut(), (dt_ms / 1000.0).max(0.0));
        self.flush_side_effects();
        self.render_if_enabled();
    }

    /// Releases all JS callbacks and closures cleanly.
    pub fn destroy(&mut self) {
        self.events.clear();
        self.c0.clear();
        self.c1.clear();
        self.c2.clear();
    }
}
