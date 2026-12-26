use crate::{RandomForestClassifier, RandomForestConfig};
use immitation_shared::wasm::mount_model;
use js_sys::JSON;
use wasm_bindgen::prelude::*;

/// Creates a standardized Random Forest classifier facade from an optional JS config object.
#[wasm_bindgen(js_name = createRandomForestClassifier)]
pub fn create_random_forest_classifier(opts: JsValue) -> JsValue {
    let config: RandomForestConfig = if opts.is_undefined() || opts.is_null() {
        RandomForestConfig::default()
    } else {
        let json_str = opts
            .as_string()
            .or_else(|| JSON::stringify(&opts).ok().and_then(|s| s.as_string()))
            .unwrap_or_default();
        serde_json::from_str(&json_str).unwrap_or_default()
    };
    mount_model(Box::new(RandomForestClassifier::new(config)))
}
