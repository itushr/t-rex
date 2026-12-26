use crate::wasm::host::SharedHost;
use crate::wasm::js_bind::{def_fn0, def_fn1, def_prop};
use js_sys::{JSON, Object};
use wasm_bindgen::JsValue;

fn js_to_json_str(val: &JsValue) -> Result<String, String> {
    if let Some(s) = val.as_string() {
        return Ok(s);
    }
    JSON::stringify(val)
        .map_err(|e| format!("{e:?}"))?
        .as_string()
        .ok_or_else(|| "Failed to serialize reward policy to JSON".into())
}

/// Attaches `setRewards`, `reward`, `totalReward`, `consumeReward`, and `resetReward` to JS facade.
pub fn attach_reward_api(host: &SharedHost, root: &Object) {
    let h = host.clone();
    def_fn1(host, root, "setRewards", move |v| {
        let json = match js_to_json_str(&v) {
            Ok(j) => j,
            Err(e) => return JsValue::from_str(&e),
        };
        let mut host_mut = h.borrow_mut();
        let allowed = host_mut.derived.reward_allowed_vars();
        match host_mut.rewards.set_policy_json_validated(&json, allowed.as_ref()) {
            Ok(()) => JsValue::UNDEFINED,
            Err(e) => JsValue::from_str(&e),
        }
    });

    let h = host.clone();
    def_prop(host, root, "reward", move || JsValue::from_f64(h.borrow().rewards.last_reward), None);

    let h = host.clone();
    def_prop(host, root, "totalReward", move || JsValue::from_f64(h.borrow().rewards.total_reward), None);

    let h = host.clone();
    def_fn0(host, root, "consumeReward", move || JsValue::from_f64(h.borrow_mut().rewards.consume()));

    let h = host.clone();
    def_fn0(host, root, "resetReward", move || {
        h.borrow_mut().rewards.reset();
        JsValue::UNDEFINED
    });
}
