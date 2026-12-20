use crate::agent::RlAgent;
use std::cell::RefCell;
use std::rc::Rc;
use wasm_bindgen::closure::Closure;
use wasm_bindgen::JsValue;

pub type SharedAgentHost = Rc<RefCell<WasmAgentHost>>;

/// Holds runtime state and JS closure handles for one WASM RL agent instance.
pub struct WasmAgentHost {
    pub agent: Box<dyn RlAgent>,
    pub c0: Vec<Closure<dyn FnMut() -> JsValue>>,
    pub c1: Vec<Closure<dyn FnMut(JsValue) -> JsValue>>,
    pub c2: Vec<Closure<dyn FnMut(JsValue, JsValue) -> JsValue>>,
}

impl WasmAgentHost {
    pub fn new(agent: Box<dyn RlAgent>) -> SharedAgentHost {
        Rc::new(RefCell::new(Self {
            agent,
            c0: Vec::new(),
            c1: Vec::new(),
            c2: Vec::new(),
        }))
    }

    pub fn destroy(&mut self) {
        self.c0.clear();
        self.c1.clear();
        self.c2.clear();
    }
}
