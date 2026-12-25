use crate::model::ImitationModel;
use crate::types::{Dataset, ParamValue};
use crate::wasm::facade_params::{build_params_obj, js_to_param};
use crate::wasm::host::{SharedModelHost, WasmModelHost};
use crate::wasm::js_bind::{
    def_fn0, def_fn1, def_fn2, def_prop, js_to_f64_vec, js_to_feature_map, js_to_json_str,
    js_to_string_vec, json_to_js, string_slice_to_js,
};
use js_sys::{Object, Reflect};
use serde_json::json;
use wasm_bindgen::JsValue;

/// Mounts any `ImitationModel` implementation as a standardized JavaScript model facade.
pub fn mount_model(model: Box<dyn ImitationModel>) -> JsValue {
    let host = WasmModelHost::new(model);
    build_model_facade(&host)
}

pub fn build_model_facade(host: &SharedModelHost) -> JsValue {
    let root = Object::new();
    let _ = Reflect::set(&root, &"id".into(), &JsValue::from_str(host.borrow().model.id()));
    let _ = Reflect::set(&root, &"params".into(), &build_params_obj(host));

    let h = host.clone();
    def_prop(
        host,
        &root,
        "isFitted",
        move || JsValue::from_bool(h.borrow().model.is_fitted()),
        None,
    );

    let h = host.clone();
    def_fn0(host, &root, "actions", move || {
        string_slice_to_js(h.borrow().model.actions())
    });

    let h = host.clone();
    def_fn0(host, &root, "features", move || {
        string_slice_to_js(h.borrow().model.features())
    });

    let h = host.clone();
    def_fn1(host, &root, "fit", move |ds_val| {
        let parsed = if let Some(s) = ds_val.as_string() {
            let trimmed = s.trim();
            if trimmed.starts_with('{') || trimmed.starts_with('[') {
                Dataset::from_json_str(trimmed)
            } else {
                Dataset::from_csv(trimmed, None, None)
            }
        } else {
            js_to_json_str(&ds_val).and_then(|j| Dataset::from_json_str(&j))
        };

        match parsed.and_then(|ds| h.borrow_mut().model.fit(&ds)) {
            Ok(metrics) => json_to_js(&serde_json::to_value(&metrics).unwrap_or_default()),
            Err(err) => json_to_js(&json!({ "error": err })),
        }
    });

    let h = host.clone();
    def_fn2(host, &root, "fitCsv", move |csv_val, target_val| {
        let csv = csv_val.as_string().unwrap_or_default();
        let target = target_val.as_string().filter(|s| !s.trim().is_empty());
        match Dataset::from_csv(&csv, target.as_deref(), None)
            .and_then(|ds| h.borrow_mut().model.fit(&ds))
        {
            Ok(metrics) => json_to_js(&serde_json::to_value(&metrics).unwrap_or_default()),
            Err(err) => json_to_js(&json!({ "error": err })),
        }
    });

    let h = host.clone();
    def_fn2(host, &root, "predict", move |feat_val, valid_val| {
        let valid = js_to_string_vec(&valid_val);
        let action = if let Some(vec) = js_to_f64_vec(&feat_val) {
            h.borrow().model.predict_vector(&vec, &valid)
        } else {
            let map = js_to_feature_map(&feat_val);
            h.borrow().model.predict(&map, &valid)
        };
        JsValue::from_str(&action)
    });

    let h = host.clone();
    def_fn2(host, &root, "predictDetail", move |feat_val, valid_val| {
        let valid = js_to_string_vec(&valid_val);
        let map = js_to_feature_map(&feat_val);
        let pred = h.borrow().model.predict_detail(&map, &valid);
        json_to_js(&serde_json::to_value(&pred).unwrap_or_default())
    });

    let h = host.clone();
    def_fn1(host, &root, "updateConfig", move |cfg_val| {
        let schema = h.borrow().model.params_schema();
        for item in schema {
            if let Ok(v) = Reflect::get(&cfg_val, &item.key.into()) {
                if !v.is_undefined() && !v.is_null() {
                    let parsed = js_to_param(item.kind, &v);
                    let _ = h.borrow_mut().model.set_param(item.key, parsed);
                }
            }
        }
        if let Ok(v) = Reflect::get(&cfg_val, &"actions".into()) {
            let acts = js_to_string_vec(&v);
            if !acts.is_empty() {
                let _ = h
                    .borrow_mut()
                    .model
                    .set_param("actions", ParamValue::StringList(acts));
            }
        }
        JsValue::UNDEFINED
    });

    let h = host.clone();
    def_fn0(host, &root, "getInspectData", move || {
        json_to_js(&h.borrow().model.inspect_json())
    });

    let h = host.clone();
    def_fn0(host, &root, "serializeModel", move || {
        json_to_js(&h.borrow().model.export_model_json())
    });

    let h = host.clone();
    def_fn1(host, &root, "loadModel", move |m_val| {
        match js_to_json_str(&m_val).and_then(|j| h.borrow_mut().model.import_model_json(&j)) {
            Ok(()) => JsValue::UNDEFINED,
            Err(e) => JsValue::from_str(&e),
        }
    });

    let h = host.clone();
    def_fn0(host, &root, "reset", move || {
        h.borrow_mut().model.reset();
        JsValue::UNDEFINED
    });

    let h = host.clone();
    def_fn0(host, &root, "destroy", move || {
        h.borrow_mut().destroy();
        JsValue::UNDEFINED
    });

    root.into()
}
