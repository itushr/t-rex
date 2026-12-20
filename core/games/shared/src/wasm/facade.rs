use crate::game::GameEngine;
use crate::wasm::convert::{obs_map_to_js, obs_vec_to_js};
use crate::wasm::facade_derived::attach_derived_api;
use crate::wasm::facade_parts::{build_controls_obj, build_lifecycle_obj, build_settings_obj};
use crate::wasm::facade_reward::attach_reward_api;
use crate::wasm::host::{SharedHost, WasmHost};
use crate::wasm::js_bind::{def_fn0, def_fn1, def_fn2, def_prop};
use js_sys::{Array, Function, Object, Reflect};
use wasm_bindgen::{JsCast, JsValue};
use web_sys::HtmlCanvasElement;

/// Mounts any `GameEngine` implementation as a standardized JS game facade object.
pub fn mount_game(game: Box<dyn GameEngine>) -> JsValue {
    let host = WasmHost::new(game);
    build_facade(&host)
}

/// Mounts an already-constructed `SharedHost` as a standardized JS game facade object.
pub fn build_facade(host: &SharedHost) -> JsValue {
    let root = Object::new();
    let _ = Reflect::set(&root, &"id".into(), &JsValue::from_str(host.borrow().game.id()));

    let h_obs = host.clone();
    def_prop(host, &root, "observations", move || obs_map_to_js(&h_obs.borrow().game.observations()), None);

    let h_keys = host.clone();
    def_fn0(host, &root, "observationKeys", move || {
        let arr = Array::new();
        for k in h_keys.borrow().game.observation_keys() { arr.push(&JsValue::from_str(k)); }
        arr.into()
    });
    let h_vec = host.clone();
    def_fn0(host, &root, "observationVector", move || obs_vec_to_js(&h_vec.borrow().game.observation_vector()));

    let _ = Reflect::set(&root, &"settings".into(), &build_settings_obj(host));
    let _ = Reflect::set(&root, &"controls".into(), &build_controls_obj(host));
    let _ = Reflect::set(&root, &"lifecycle".into(), &build_lifecycle_obj(host));
    attach_derived_api(host, &root);
    attach_reward_api(host, &root);
    attach_event_and_render_api(host, &root);
    root.into()
}

fn attach_event_and_render_api(host: &SharedHost, root: &Object) {
    for fn_name in ["onEvent", "onevent"] {
        let h = host.clone();
        def_fn2(host, root, fn_name, move |ev_name, cb_val| {
            let name = ev_name.as_string().unwrap_or_else(|| "*".into());
            let Ok(cb) = cb_val.dyn_into::<Function>() else { return JsValue::UNDEFINED };
            h.borrow_mut().events.on(name.clone(), cb.clone());
            let h_unsub = h.clone();
            let unsub_obj = Object::new();
            def_fn0(&h, &unsub_obj, "off", move || {
                h_unsub.borrow_mut().events.off(&name, &cb);
                JsValue::UNDEFINED
            });
            Reflect::get(&unsub_obj, &"off".into()).unwrap_or(JsValue::UNDEFINED)
        });
    }
    let h_off = host.clone();
    def_fn2(host, root, "offEvent", move |ev_name, cb_val| {
        if let (Some(n), Ok(cb)) = (ev_name.as_string(), cb_val.dyn_into::<Function>()) {
            h_off.borrow_mut().events.off(&n, &cb);
        }
        JsValue::UNDEFINED
    });
    let h_attach = host.clone();
    def_fn1(host, root, "attachCanvas", move |canvas_val| {
        if let Ok(canvas) = canvas_val.dyn_into::<HtmlCanvasElement>() {
            let w = canvas.client_width().max(1) as f64;
            let h = canvas.client_height().max(1) as f64;
            let mut m = h_attach.borrow_mut();
            let _ = m.renderer.attach(canvas, w, h);
            m.render_if_enabled();
        }
        JsValue::UNDEFINED
    });
    let h_resize = host.clone();
    def_fn2(host, root, "resize", move |w, h| {
        let mut m = h_resize.borrow_mut();
        m.renderer.resize(w.as_f64().unwrap_or(600.0), h.as_f64().unwrap_or(150.0));
        m.render_if_enabled();
        JsValue::UNDEFINED
    });
    let h_render = host.clone();
    def_fn0(host, root, "render", move || { h_render.borrow_mut().render_if_enabled(); JsValue::UNDEFINED });
    let h_destroy = host.clone();
    def_fn0(host, root, "destroy", move || { h_destroy.borrow_mut().destroy(); JsValue::UNDEFINED });
}
