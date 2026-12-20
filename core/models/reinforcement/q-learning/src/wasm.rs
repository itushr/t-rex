use crate::{QConfig, QLearningAgent};
use js_sys::JSON;
use rl_shared::wasm::mount_agent;
use wasm_bindgen::prelude::*;

/// Creates a standardized Q-Learning RL agent facade from an optional JS config object.
#[wasm_bindgen(js_name = createQLearningAgent)]
pub fn create_q_learning_agent(opts: JsValue) -> JsValue {
    let config: QConfig = if opts.is_undefined() || opts.is_null() {
        QConfig::default()
    } else {
        let json_str = opts
            .as_string()
            .or_else(|| JSON::stringify(&opts).ok().and_then(|s| s.as_string()))
            .unwrap_or_default();
        serde_json::from_str(&json_str).unwrap_or_default()
    };
    mount_agent(Box::new(QLearningAgent::new(config)))
}
