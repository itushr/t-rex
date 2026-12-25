use crate::types::{FeatureMap, json_to_feature_value};
use crate::wasm::host::SharedModelHost;
use js_sys::{Array, Float32Array, Float64Array, JSON, Object, Reflect};
use wasm_bindgen::closure::Closure;
use wasm_bindgen::{JsCast, JsValue};

pub fn def_fn0<F>(host: &SharedModelHost, target: &Object, name: &str, f: F)
where
    F: FnMut() -> JsValue + 'static,
{
    let cb = Closure::wrap(Box::new(f) as Box<dyn FnMut() -> JsValue>);
    let _ = Reflect::set(target, &name.into(), cb.as_ref());
    host.borrow_mut().c0.push(cb);
}

pub fn def_fn1<F>(host: &SharedModelHost, target: &Object, name: &str, f: F)
where
    F: FnMut(JsValue) -> JsValue + 'static,
{
    let cb = Closure::wrap(Box::new(f) as Box<dyn FnMut(JsValue) -> JsValue>);
    let _ = Reflect::set(target, &name.into(), cb.as_ref());
    host.borrow_mut().c1.push(cb);
}

pub fn def_fn2<F>(host: &SharedModelHost, target: &Object, name: &str, f: F)
where
    F: FnMut(JsValue, JsValue) -> JsValue + 'static,
{
    let cb = Closure::wrap(Box::new(f) as Box<dyn FnMut(JsValue, JsValue) -> JsValue>);
    let _ = Reflect::set(target, &name.into(), cb.as_ref());
    host.borrow_mut().c2.push(cb);
}

pub fn def_prop(
    host: &SharedModelHost,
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

pub fn string_slice_to_js(slice: &[String]) -> JsValue {
    let arr = Array::new();
    for item in slice {
        arr.push(&JsValue::from_str(item));
    }
    arr.into()
}

pub fn js_to_f64_vec(val: &JsValue) -> Option<Vec<f64>> {
    if let Some(f32_arr) = val.dyn_ref::<Float32Array>() {
        return Some(f32_arr.to_vec().into_iter().map(f64::from).collect());
    }
    if let Some(f64_arr) = val.dyn_ref::<Float64Array>() {
        return Some(f64_arr.to_vec());
    }
    if Array::is_array(val) {
        return Some(
            Array::from(val)
                .iter()
                .map(|v| v.as_f64().unwrap_or(0.0))
                .collect(),
        );
    }
    None
}

pub fn js_to_feature_map(val: &JsValue) -> FeatureMap {
    let mut map = FeatureMap::new();
    let Ok(json_str) = js_to_json_str(val) else {
        return map;
    };
    let Ok(serde_json::Value::Object(obj)) = serde_json::from_str::<serde_json::Value>(&json_str)
    else {
        return map;
    };
    for (k, v) in obj {
        if let Some(fv) = json_to_feature_value(&v) {
            map.insert(k, fv);
        }
    }
    map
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
