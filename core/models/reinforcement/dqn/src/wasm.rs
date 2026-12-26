use crate::{DqnAgent, DqnConfig};
use js_sys::JSON;
use rl_shared::wasm::mount_agent;
use wasm_bindgen::prelude::*;

/// Creates a standardized DQN RL agent facade from an optional JS config object.
#[wasm_bindgen(js_name = createDqnAgent)]
pub fn create_dqn_agent(opts: JsValue) -> JsValue {
    let config: DqnConfig = if opts.is_undefined() || opts.is_null() {
        DqnConfig::default()
    } else {
        let json_str = opts
            .as_string()
            .or_else(|| JSON::stringify(&opts).ok().and_then(|s| s.as_string()))
            .unwrap_or_default();
        serde_json::from_str(&json_str).unwrap_or_default()
    };
    mount_agent(Box::new(DqnAgent::new(config)))
}
