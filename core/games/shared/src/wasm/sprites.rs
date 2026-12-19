use std::collections::HashMap;
use web_sys::HtmlImageElement;

/// Loads and caches sprite sheet `HtmlImageElement` instances for WASM rendering.
#[derive(Default)]
pub struct SpriteRegistry {
    images: HashMap<&'static str, HtmlImageElement>,
}

impl SpriteRegistry {
    /// Loads an image asynchronously from `url` and registers it under `key`.
    pub fn register_url(&mut self, key: &'static str, url: &str) -> Result<(), String> {
        let img = HtmlImageElement::new().map_err(|e| format!("{e:?}"))?;
        img.set_src(url);
        self.images.insert(key, img);
        Ok(())
    }

    /// Registers an already-constructed `HtmlImageElement` under `key`.
    pub fn register_element(&mut self, key: &'static str, img: HtmlImageElement) {
        self.images.insert(key, img);
    }

    /// Returns a ready-to-draw image if registered and finished loading.
    pub fn get_ready(&self, key: &str) -> Option<&HtmlImageElement> {
        self.images
            .get(key)
            .filter(|img| img.complete() && img.natural_width() > 0)
    }
}
