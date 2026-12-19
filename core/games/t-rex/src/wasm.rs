use crate::game::TrexGame;
use game_shared::wasm::{WasmHost, build_facade};
use serde::Deserialize;
use wasm_bindgen::prelude::*;

const SOUNDS_JSON: &str = include_str!("../assets/sounds.json");
const SPRITE_1X_URL: &str = "/games/t-rex/default_100_percent/100-offline-sprite.png";
const SPRITE_2X_URL: &str = "/games/t-rex/default_200_percent/200-offline-sprite.png";

#[derive(Deserialize)]
struct SoundPack {
    press: String,
    hit: String,
    reached: String,
}

/// Creates a standardized T-Rex game facade with sprites and sound assets registered.
#[wasm_bindgen(js_name = createTrexGame)]
pub fn create_trex_game() -> JsValue {
    let host = WasmHost::new(Box::new(TrexGame::interactive()));
    {
        let mut h = host.borrow_mut();
        let _ = h.renderer.sprites.register_url("ldpi", SPRITE_1X_URL);
        let _ = h.renderer.sprites.register_url("hdpi", SPRITE_2X_URL);
        if let Ok(pack) = serde_json::from_str::<SoundPack>(SOUNDS_JSON) {
            let _ = h.audio.register("press", &pack.press);
            let _ = h.audio.register("hit", &pack.hit);
            let _ = h.audio.register("reached", &pack.reached);
        }
    }
    build_facade(&host)
}
