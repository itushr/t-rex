use crate::wasm::host::SharedAgentHost;
use js_sys::{Array, JSON, Object, Reflect};
use wasm_bindgen::closure::Closure;
use wasm_bindgen::JsValue;

pub fn def_fn0<F>(host: &SharedAgentHost, target: &Object, name: &str, f: F)
where
    F: FnMut() -> JsValue + 'static,
{
    let cb = Closure::wrap(Box::new(f) as Box<dyn FnMut() -> JsValue>);
    let _ = Reflect::set(target, &name.into(), cb.as_ref());
    host.borrow_mut().c0.push(cb);
}

pub fn def_fn1<F>(host: &SharedAgentHost, target: &Object, name: &str, f: F)
where
    F: FnMut(JsValue) -> JsValue + 'static,
{
    let cb = Closure::wrap(Box::new(f) as Box<dyn FnMut(JsValue) -> JsValue>);
    let _ = Reflect::set(target, &name.into(), cb.as_ref());
    host.borrow_mut().c1.push(cb);
}

pub fn def_fn2<F>(host: &SharedAgentHost, target: &Object, name: &str, f: F)
where
    F: FnMut(JsValue, JsValue) -> JsValue + 'static,
{
    let cb = Closure::wrap(Box::new(f) as Box<dyn FnMut(JsValue, JsValue) -> JsValue>);
    let _ = Reflect::set(target, &name.into(), cb.as_ref());
    host.borrow_mut().c2.push(cb);
}

pub fn def_prop(
    host: &SharedAgentHost,
    target: &Object,
    name: &str,
    getter: impl FnMut() -> JsValue + 'static,
    setter: Option<Box<dyn FnMut(JsValue) -> JsValue>>,
) {
    let desc = Object::new();
    let get_cb = Closure::wrap(Box::new(getter) as Box<dyn FnMut() -> JsValue>);
    let _ = Reflect::set(&desc, &"enumerable".into(), &JsValue::TRUE);
    let _ = Reflect::set(&desc, &"get".into(), get_cb.as_ref());
    host.borrow_mut().c0.push(get_cb);
    if let Some(set_fn) = setter {
        let set_cb = Closure::wrap(set_fn);
        let _ = Reflect::set(&desc, &"set".into(), set_cb.as_ref());
        host.borrow_mut().c1.push(set_cb);
    }
    let _ = Object::define_property(target, &name.into(), &desc);
}

pub fn js_to_string_vec(val: &JsValue) -> Vec<String> {
    if !Array::is_array(val) {
        return Vec::new();
    }
    Array::from(val)
        .iter()
        .filter_map(|item| item.as_string())
        .collect()
}

pub fn js_to_json_str(val: &JsValue) -> Result<String, String> {
    if let Some(s) = val.as_string() {
        return Ok(s);
    }
    JSON::stringify(val)
        .map_err(|e| format!("{e:?}"))?
        .as_string()
        .ok_or_else(|| "Failed to serialize JS value to JSON".into())
}

pub fn json_to_js(val: &serde_json::Value) -> JsValue {
    match serde_json::to_string(val) {
        Ok(s) => JSON::parse(&s).unwrap_or(JsValue::NULL),
        Err(_) => JsValue::NULL,
    }
}
