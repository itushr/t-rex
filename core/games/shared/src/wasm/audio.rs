use crate::audio::AudioCue;
use std::collections::HashMap;
use web_sys::HtmlAudioElement;

/// Plays logical `AudioCue` events in browser WASM using `HtmlAudioElement`.
#[derive(Default)]
pub struct AudioPlayer {
    elements: HashMap<&'static str, HtmlAudioElement>,
}

impl AudioPlayer {
    /// Registers a sound source (URL or base64 data URI) under a cue key.
    pub fn register(&mut self, key: &'static str, src: &str) -> Result<(), String> {
        let el = HtmlAudioElement::new_with_src(src).map_err(|e| format!("{e:?}"))?;
        el.set_preload("auto");
        self.elements.insert(key, el);
        Ok(())
    }

    /// Executes pending audio cues (skipped cleanly if browser blocks autoplay).
    pub fn process(&self, cues: &[AudioCue]) {
        for cue in cues {
            match cue {
                AudioCue::Play(key) => {
                    if let Some(el) = self.elements.get(key) {
                        el.set_current_time(0.0);
                        let _ = el.play();
                    }
                }
                AudioCue::Stop(key) => {
                    if let Some(el) = self.elements.get(key) {
                        let _ = el.pause();
                        el.set_current_time(0.0);
                    }
                }
            }
        }
    }
}
