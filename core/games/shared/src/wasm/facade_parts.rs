use crate::settings::{SettingKind, SettingValue};
use crate::wasm::convert::setting_to_js;
use crate::wasm::host::SharedHost;
use crate::wasm::js_bind::{def_fn0, def_fn1, def_fn2, def_prop};
use js_sys::{Array, Object, Reflect};
use wasm_bindgen::JsValue;

/// Builds the `game.settings` object with live typed properties from schema.
pub fn build_settings_obj(host: &SharedHost) -> Object {
    let obj = Object::new();
    let schema = host.borrow().game.settings_schema();
    for item in schema {
        let key = item.key;
        let kind = item.kind;
        let h_get = host.clone();
        let h_set = host.clone();
        let setter = Box::new(move |val: JsValue| -> JsValue {
            let parsed = match kind {
                SettingKind::Bool => SettingValue::Bool(val.as_bool().unwrap_or(false)),
                SettingKind::Number => SettingValue::Number(val.as_f64().unwrap_or(1.0)),
                SettingKind::Text => SettingValue::Text(val.as_string().unwrap_or_default()),
            };
            let _ = h_set.borrow_mut().game.set_setting(key, parsed);
            JsValue::UNDEFINED
        }) as Box<dyn FnMut(JsValue) -> JsValue>;
        def_prop(host, &obj, key, move || {
            h_get.borrow().game.get_setting(key).map(setting_to_js).unwrap_or(JsValue::UNDEFINED)
        }, Some(setter));
    }
    obj
}

/// Builds the `game.controls` object from the game's control schema.
pub fn build_controls_obj(host: &SharedHost) -> Object {
    let obj = Object::new();
    let schema = host.borrow().game.controls_schema();
    for ctrl in schema {
        let name = ctrl.name;
        let h = host.clone();
        def_fn1(host, &obj, name, move |arg: JsValue| {
            let active = arg.as_bool().unwrap_or(true);
            let mut m = h.borrow_mut();
            let _ = m.game.dispatch_control(name, active);
            m.flush_side_effects();
            JsValue::UNDEFINED
        });
    }
    let h_act = host.clone();
    def_fn2(host, &obj, "action", move |name_val, active_val| {
        if let Some(name) = name_val.as_string() {
            let active = active_val.as_bool().unwrap_or(true);
            let mut m = h_act.borrow_mut();
            let _ = m.game.dispatch_control(&name, active);
            m.flush_side_effects();
        }
        JsValue::UNDEFINED
    });
    let h_valid = host.clone();
    def_fn0(host, &obj, "validActions", move || {
        let arr = Array::new();
        for name in h_valid.borrow().game.valid_controls() { arr.push(&JsValue::from_str(name)); }
        arr.into()
    });
    obj
}

/// Builds the `game.lifecycle` object (`start`, `pause`, `resume`, `restart`, `step`, `status`).
pub fn build_lifecycle_obj(host: &SharedHost) -> Object {
    let obj = Object::new();
    macro_rules! lc_method {
        ($name:literal, $method:ident) => {{
            let h = host.clone();
            def_fn0(host, &obj, $name, move || {
                let mut m = h.borrow_mut();
                m.game.$method();
                m.flush_side_effects();
                m.render_if_enabled();
                JsValue::UNDEFINED
            });
        }};
    }
    lc_method!("start", start);
    lc_method!("pause", pause);
    lc_method!("resume", resume);
    lc_method!("restart", restart);

    let h_step = host.clone();
    def_fn1(host, &obj, "step", move |dt| {
        h_step.borrow_mut().step_ms(dt.as_f64().unwrap_or(16.6667));
        JsValue::UNDEFINED
    });
    let h_status = host.clone();
    def_fn0(host, &obj, "status", move || JsValue::from_str(h_status.borrow().game.status().as_str()));
    let _ = Reflect::set(&obj, &"id".into(), &JsValue::from_str(host.borrow().game.id()));
    obj
}
