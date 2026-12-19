use serde::{Deserialize, Serialize};

/// Standardized lifecycle status across all games.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum GameStatus {
    Waiting,
    Playing,
    Paused,
    GameOver,
}

impl GameStatus {
    /// Returns the canonical lowercase string name for JS and telemetry.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Waiting => "waiting",
            Self::Playing => "playing",
            Self::Paused => "paused",
            Self::GameOver => "game_over",
        }
    }
}
