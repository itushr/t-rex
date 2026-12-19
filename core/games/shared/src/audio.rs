/// Abstract sound cue emitted by a game when `settings.sound` is enabled.
#[derive(Debug, Clone)]
pub enum AudioCue {
    Play(&'static str),
    Stop(&'static str),
}

/// Queue of pending audio cues drained by the runtime (WASM browser or ignored headless).
#[derive(Debug, Default)]
pub struct AudioQueue {
    cues: Vec<AudioCue>,
}

impl AudioQueue {
    /// Queues a sound effect to play by logical cue key.
    pub fn play(&mut self, key: &'static str) {
        self.cues.push(AudioCue::Play(key));
    }

    /// Queues a sound effect to stop and reset by logical cue key.
    pub fn stop(&mut self, key: &'static str) {
        self.cues.push(AudioCue::Stop(key));
    }

    /// Drains all queued audio cues.
    pub fn drain(&mut self) -> Vec<AudioCue> {
        std::mem::take(&mut self.cues)
    }

    /// Clears all pending cues without playing.
    pub fn clear(&mut self) {
        self.cues.clear();
    }
}
