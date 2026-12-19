use crate::events::{EventValue, GameEvent};
use js_sys::{Function, Object, Reflect};
use std::collections::HashMap;
use wasm_bindgen::JsValue;

/// Dispatches Rust `GameEvent` items to registered JavaScript callbacks.
#[derive(Default)]
pub struct JsEventBus {
    listeners: HashMap<String, Vec<Function>>,
}

impl JsEventBus {
    /// Registers a JS callback for a specific event name or `"*"` for all events.
    pub fn on(&mut self, event_name: String, cb: Function) {
        self.listeners.entry(event_name).or_default().push(cb);
    }

    /// Unregisters a previously added JS callback.
    pub fn off(&mut self, event_name: &str, cb: &Function) {
        if let Some(list) = self.listeners.get_mut(event_name) {
            list.retain(|f| f != cb);
        }
    }

    /// Clears all listeners (used on destroy).
    pub fn clear(&mut self) {
        self.listeners.clear();
    }

    /// Emits all events in order to matching and wildcard (`"*"`) listeners.
    pub fn emit(&self, events: &[GameEvent]) {
        if self.listeners.is_empty() || events.is_empty() {
            return;
        }
        for ev in events {
            let payload = event_to_js(ev);
            if let Some(cbs) = self.listeners.get(ev.name) {
                for cb in cbs {
                    let _ = cb.call1(&JsValue::NULL, &payload);
                }
            }
            if let Some(cbs) = self.listeners.get("*") {
                for cb in cbs {
                    let _ = cb.call1(&JsValue::NULL, &payload);
                }
            }
        }
    }
}

fn event_to_js(ev: &GameEvent) -> JsValue {
    let obj = Object::new();
    let _ = Reflect::set(&obj, &"name".into(), &JsValue::from_str(ev.name));
    let _ = Reflect::set(&obj, &"value".into(), &JsValue::from_f64(ev.value));
    for field in &ev.fields {
        let v = match &field.value {
            EventValue::Bool(b) => JsValue::from_bool(*b),
            EventValue::Number(n) => JsValue::from_f64(*n),
            EventValue::Text(s) => JsValue::from_str(s),
        };
        let _ = Reflect::set(&obj, &field.key.into(), &v);
    }
    obj.into()
}
