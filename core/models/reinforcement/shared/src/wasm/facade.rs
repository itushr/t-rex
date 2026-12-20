use crate::agent::RlAgent;
use crate::types::{ParamValue, Transition};
use crate::wasm::facade_params::{build_params_obj, js_to_param};
use crate::wasm::host::{SharedAgentHost, WasmAgentHost};
use crate::wasm::js_bind::{def_fn0, def_fn1, def_fn2, js_to_json_str, js_to_string_vec, json_to_js};
use js_sys::{Object, Reflect};
use wasm_bindgen::JsValue;

/// Mounts any `RlAgent` implementation as a standardized JavaScript RL agent facade.
pub fn mount_agent(agent: Box<dyn RlAgent>) -> JsValue {
    let host = WasmAgentHost::new(agent);
    build_agent_facade(&host)
}

pub fn build_agent_facade(host: &SharedAgentHost) -> JsValue {
    let root = Object::new();
    let _ = Reflect::set(&root, &"id".into(), &JsValue::from_str(host.borrow().agent.id()));
    let _ = Reflect::set(&root, &"params".into(), &build_params_obj(host));

    let h = host.clone();
    def_fn2(host, &root, "predict", move |state_val, valid_val| {
        let state = state_val.as_string().unwrap_or_default();
        let valid = js_to_string_vec(&valid_val);
        JsValue::from_str(&h.borrow_mut().agent.predict(&state, &valid))
    });

    let h = host.clone();
    def_fn2(host, &root, "selectAction", move |state_val, valid_val| {
        let state = state_val.as_string().unwrap_or_default();
        let valid = js_to_string_vec(&valid_val);
        JsValue::from_str(&h.borrow_mut().agent.select_action(&state, &valid))
    });

    let h = host.clone();
    def_fn0(host, &root, "getLastPredictedAction", move || {
        h.borrow()
            .agent
            .last_predicted_action()
            .map(JsValue::from_str)
            .unwrap_or(JsValue::NULL)
    });

    let h = host.clone();
    def_fn1(host, &root, "recordStep", move |t_val| {
        if let Ok(json) = js_to_json_str(&t_val) {
            if let Ok(t) = serde_json::from_str::<Transition>(&json) {
                h.borrow_mut().agent.record_step(t);
            }
        }
        JsValue::UNDEFINED
    });

    let h = host.clone();
    def_fn1(host, &root, "endEpisode", move |pen_val| {
        h.borrow_mut().agent.end_episode(pen_val.as_f64().unwrap_or(0.0));
        JsValue::UNDEFINED
    });

    let h = host.clone();
    def_fn1(host, &root, "updateConfig", move |cfg_val| {
        let schema = h.borrow().agent.params_schema();
        for item in schema {
            if let Ok(v) = Reflect::get(&cfg_val, &item.key.into()) {
                if !v.is_undefined() && !v.is_null() {
                    let parsed = js_to_param(item.kind, &v);
                    let _ = h.borrow_mut().agent.set_param(item.key, parsed);
                }
            }
        }
        if let Ok(v) = Reflect::get(&cfg_val, &"actions".into()) {
            let acts = js_to_string_vec(&v);
            if !acts.is_empty() {
                let _ = h.borrow_mut().agent.set_param("actions", ParamValue::StringList(acts));
            }
        }
        JsValue::UNDEFINED
    });

    let h = host.clone();
    def_fn0(host, &root, "getInspectData", move || json_to_js(&h.borrow().agent.inspect_json()));

    let h = host.clone();
    def_fn0(host, &root, "serializePolicy", move || json_to_js(&h.borrow().agent.export_policy_json()));

    let h = host.clone();
    def_fn1(host, &root, "loadPolicy", move |p_val| {
        match js_to_json_str(&p_val).and_then(|j| h.borrow_mut().agent.import_policy_json(&j)) {
            Ok(()) => JsValue::UNDEFINED,
            Err(e) => JsValue::from_str(&e),
        }
    });

    let h = host.clone();
    def_fn0(host, &root, "reset", move || { h.borrow_mut().agent.reset(); JsValue::UNDEFINED });

    let h = host.clone();
    def_fn0(host, &root, "destroy", move || { h.borrow_mut().destroy(); JsValue::UNDEFINED });

    root.into()
}
