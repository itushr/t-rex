use crate::{DecisionTreeClassifier, DecisionTreeConfig};
use immitation_shared::wasm::mount_model;
use js_sys::JSON;
use wasm_bindgen::prelude::*;

/// Creates a standardized Decision Tree classifier facade from an optional JS config object.
#[wasm_bindgen(js_name = createDecisionTreeClassifier)]
pub fn create_decision_tree_classifier(opts: JsValue) -> JsValue {
    let config: DecisionTreeConfig = if opts.is_undefined() || opts.is_null() {
        DecisionTreeConfig::default()
    } else {
        let json_str = opts
            .as_string()
            .or_else(|| JSON::stringify(&opts).ok().and_then(|s| s.as_string()))
            .unwrap_or_default();
        serde_json::from_str(&json_str).unwrap_or_default()
    };
    mount_model(Box::new(DecisionTreeClassifier::new(config)))
}
