use crate::derived::ast::Value;
use crate::wasm::convert::obs_vec_to_js;
use crate::wasm::host::SharedHost;
use crate::wasm::js_bind::{def_fn0, def_fn1, def_prop};
use js_sys::{Array, JSON, Object, Reflect};
use wasm_bindgen::JsValue;

fn pairs_to_js(pairs: &[(String, Value)]) -> JsValue {
    let obj = Object::new();
    for (k, v) in pairs {
        let js_v = match v {
            Value::Number(n) => JsValue::from_f64(*n),
            Value::Bool(b) => JsValue::from_bool(*b),
            Value::Text(s) => JsValue::from_str(s),
        };
        let _ = Reflect::set(&obj, &k.as_str().into(), &js_v);
    }
    obj.into()
}

fn keys_to_js(keys: &[&str]) -> JsValue {
    let arr = Array::new();
    for k in keys { arr.push(&JsValue::from_str(k)); }
    arr.into()
}

fn js_to_json_str(val: &JsValue) -> Result<String, String> {
    if let Some(s) = val.as_string() { return Ok(s); }
    JSON::stringify(val)
        .map_err(|e| format!("{e:?}"))?
        .as_string()
        .ok_or_else(|| "Failed to serialize spec to JSON".into())
}

/// Attaches `setVariables`/`variables`/`variableKeys`/`variableVector`,
/// `setFeatures`/`features`/`featureKeys`/`featureVector`, and
/// `setState`/`state`/`stateKeys`/`stateKey`/`stateVector` onto the JS game facade.
pub fn attach_derived_api(host: &SharedHost, root: &Object) {
    let h = host.clone();
    def_fn1(host, root, "setAllowedObservations", move |v| {
        if v.is_undefined() || v.is_null() {
            h.borrow_mut().derived.set_allowed_observations(None);
            return JsValue::UNDEFINED;
        }
        match js_to_json_str(&v).and_then(|j| h.borrow_mut().derived.set_allowed_observations_json(&j)) {
            Ok(()) => JsValue::UNDEFINED,
            Err(e) => JsValue::from_str(&e),
        }
    });
    let h = host.clone();
    def_fn0(host, root, "allowedObservations", move || {
        match h.borrow().derived.allowed_observations_list() {
            Some(list) => {
                let arr = Array::new();
                for k in list { arr.push(&JsValue::from_str(&k)); }
                arr.into()
            }
            None => JsValue::NULL,
        }
    });

    let h = host.clone();
    def_fn1(host, root, "setVariables", move |v| match js_to_json_str(&v).and_then(|j| h.borrow_mut().derived.set_variables_json(&j)) {
        Ok(()) => JsValue::UNDEFINED,
        Err(e) => JsValue::from_str(&e),
    });
    let h = host.clone();
    def_prop(host, root, "variables", move || {
        let m = h.borrow();
        pairs_to_js(&m.derived.eval_variables(&m.game.observations()))
    }, None);
    let h = host.clone();
    def_fn0(host, root, "variableKeys", move || keys_to_js(&h.borrow().derived.variables.keys()));
    let h = host.clone();
    def_fn0(host, root, "variableVector", move || {
        let m = h.borrow();
        obs_vec_to_js(&m.derived.eval_variable_vector(&m.game.observations()))
    });

    let h = host.clone();
    def_fn1(host, root, "setFeatures", move |v| match js_to_json_str(&v).and_then(|j| h.borrow_mut().derived.set_features_json(&j)) {
        Ok(()) => JsValue::UNDEFINED,
        Err(e) => JsValue::from_str(&e),
    });
    let h = host.clone();
    def_prop(host, root, "features", move || {
        let m = h.borrow();
        pairs_to_js(&m.derived.eval_features(&m.game.observations()))
    }, None);
    let h = host.clone();
    def_fn0(host, root, "featureKeys", move || keys_to_js(&h.borrow().derived.features.keys()));
    let h = host.clone();
    def_fn0(host, root, "featureVector", move || {
        let m = h.borrow();
        obs_vec_to_js(&m.derived.eval_feature_vector(&m.game.observations()))
    });

    let h = host.clone();
    def_fn1(host, root, "setState", move |v| match js_to_json_str(&v).and_then(|j| h.borrow_mut().derived.set_state_json(&j)) {
        Ok(()) => JsValue::UNDEFINED,
        Err(e) => JsValue::from_str(&e),
    });
    let h = host.clone();
    def_prop(host, root, "state", move || {
        let m = h.borrow();
        pairs_to_js(&m.derived.eval_state(&m.game.observations()))
    }, None);
    let h = host.clone();
    def_fn0(host, root, "stateKeys", move || keys_to_js(&h.borrow().derived.state.keys()));
    let h = host.clone();
    def_fn0(host, root, "stateKey", move || {
        let m = h.borrow();
        JsValue::from_str(&m.derived.eval_state_key(&m.game.observations()))
    });
    let h = host.clone();
    def_fn0(host, root, "stateVector", move || {
        let m = h.borrow();
        obs_vec_to_js(&m.derived.eval_state_vector(&m.game.observations()))
    });
}
