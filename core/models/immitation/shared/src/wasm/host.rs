use crate::model::ImitationModel;
use std::cell::RefCell;
use std::rc::Rc;
use wasm_bindgen::closure::Closure;
use wasm_bindgen::JsValue;

pub type SharedModelHost = Rc<RefCell<WasmModelHost>>;

/// Holds runtime state and JS closure handles for one WASM imitation model instance.
pub struct WasmModelHost {
    pub model: Box<dyn ImitationModel>,
    pub c0: Vec<Closure<dyn FnMut() -> JsValue>>,
    pub c1: Vec<Closure<dyn FnMut(JsValue) -> JsValue>>,
    pub c2: Vec<Closure<dyn FnMut(JsValue, JsValue) -> JsValue>>,
}

impl WasmModelHost {
    pub fn new(model: Box<dyn ImitationModel>) -> SharedModelHost {
        Rc::new(RefCell::new(Self {
            model,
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
