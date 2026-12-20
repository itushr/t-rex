use crate::types::{ParamKind, ParamValue};
use crate::wasm::host::SharedAgentHost;
use crate::wasm::js_bind::{def_prop, js_to_string_vec};
use js_sys::{Array, Object};
use wasm_bindgen::JsValue;

pub fn param_to_js(val: ParamValue) -> JsValue {
    match val {
        ParamValue::Bool(b) => JsValue::from_bool(b),
        ParamValue::Number(n) => JsValue::from_f64(n),
        ParamValue::Text(s) => JsValue::from_str(&s),
        ParamValue::StringList(list) => {
            let arr = Array::new();
            for item in list {
                arr.push(&JsValue::from_str(&item));
            }
            arr.into()
        }
    }
}

pub fn js_to_param(kind: ParamKind, val: &JsValue) -> ParamValue {
    match kind {
        ParamKind::Bool => ParamValue::Bool(val.as_bool().unwrap_or(false)),
        ParamKind::Number => ParamValue::Number(val.as_f64().unwrap_or(0.0)),
        ParamKind::Text => ParamValue::Text(val.as_string().unwrap_or_default()),
        ParamKind::StringList => ParamValue::StringList(js_to_string_vec(val)),
    }
}

/// Builds the live `agent.params` object with typed getters/setters from `params_schema()`.
pub fn build_params_obj(host: &SharedAgentHost) -> Object {
    let obj = Object::new();
    let schema = host.borrow().agent.params_schema();
    for item in schema {
        let key = item.key;
        let kind = item.kind;
        let h_get = host.clone();
        let h_set = host.clone();
        let setter = Box::new(move |val: JsValue| -> JsValue {
            let parsed = js_to_param(kind, &val);
            let _ = h_set.borrow_mut().agent.set_param(key, parsed);
            JsValue::UNDEFINED
        }) as Box<dyn FnMut(JsValue) -> JsValue>;
        def_prop(
            host,
            &obj,
            key,
            move || {
                h_get
                    .borrow()
                    .agent
                    .get_param(key)
                    .map(param_to_js)
                    .unwrap_or(JsValue::UNDEFINED)
            },
            Some(setter),
        );
    }
    obj
}
