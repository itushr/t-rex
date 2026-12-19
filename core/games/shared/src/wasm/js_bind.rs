use crate::wasm::host::SharedHost;
use js_sys::{Object, Reflect};
use wasm_bindgen::closure::Closure;
use wasm_bindgen::JsValue;

/// Registers a 0-arg method on `target` and keeps the closure alive in `host`.
pub fn def_fn0<F>(host: &SharedHost, target: &Object, name: &str, f: F)
where
    F: FnMut() -> JsValue + 'static,
{
    let cb = Closure::wrap(Box::new(f) as Box<dyn FnMut() -> JsValue>);
    let _ = Reflect::set(target, &name.into(), cb.as_ref());
    host.borrow_mut().c0.push(cb);
}

/// Registers a 1-arg method on `target` and keeps the closure alive in `host`.
pub fn def_fn1<F>(host: &SharedHost, target: &Object, name: &str, f: F)
where
    F: FnMut(JsValue) -> JsValue + 'static,
{
    let cb = Closure::wrap(Box::new(f) as Box<dyn FnMut(JsValue) -> JsValue>);
    let _ = Reflect::set(target, &name.into(), cb.as_ref());
    host.borrow_mut().c1.push(cb);
}

/// Registers a 2-arg method on `target` and keeps the closure alive in `host`.
pub fn def_fn2<F>(host: &SharedHost, target: &Object, name: &str, f: F)
where
    F: FnMut(JsValue, JsValue) -> JsValue + 'static,
{
    let cb = Closure::wrap(Box::new(f) as Box<dyn FnMut(JsValue, JsValue) -> JsValue>);
    let _ = Reflect::set(target, &name.into(), cb.as_ref());
    host.borrow_mut().c2.push(cb);
}

/// Defines a live getter/setter property on `target` using `Object.defineProperty`.
pub fn def_prop(
    host: &SharedHost,
    target: &Object,
    name: &str,
    getter: impl FnMut() -> JsValue + 'static,
    setter: Option<Box<dyn FnMut(JsValue) -> JsValue>>,
) {
    let desc = Object::new();
    let get_cb = Closure::wrap(Box::new(getter) as Box<dyn FnMut() -> JsValue>);
    let _ = Reflect::set(&desc, &"enumerable".into(), &JsValue::TRUE);
    let _ = Reflect::set(&desc, &"get".into(), get_cb.as_ref());
    host.borrow_mut().c0.push(get_cb);
    if let Some(set_fn) = setter {
        let set_cb = Closure::wrap(set_fn);
        let _ = Reflect::set(&desc, &"set".into(), set_cb.as_ref());
        host.borrow_mut().c1.push(set_cb);
    }
    let _ = Object::define_property(target, &name.into(), &desc);
}
