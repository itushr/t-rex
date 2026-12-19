use crate::observations::{ObservationMap, ObservationValue};
use crate::settings::SettingValue;
use js_sys::{Float32Array, Object, Reflect};
use wasm_bindgen::JsValue;

pub fn obs_map_to_js(map: &ObservationMap) -> JsValue {
    let obj = Object::new();
    for entry in &map.entries {
        let val = match &entry.value {
            ObservationValue::Number(n) => JsValue::from_f64(*n),
            ObservationValue::Bool(b) => JsValue::from_bool(*b),
            ObservationValue::Text(s) => JsValue::from_str(s),
        };
        let _ = Reflect::set(&obj, &entry.key.into(), &val);
    }
    obj.into()
}

pub fn obs_vec_to_js(vec: &[f32]) -> JsValue {
    let arr = Float32Array::new_with_length(vec.len() as u32);
    arr.copy_from(vec);
    arr.into()
}

pub fn setting_to_js(val: SettingValue) -> JsValue {
    match val {
        SettingValue::Bool(b) => JsValue::from_bool(b),
        SettingValue::Number(n) => JsValue::from_f64(n),
        SettingValue::Text(s) => JsValue::from_str(&s),
    }
}
