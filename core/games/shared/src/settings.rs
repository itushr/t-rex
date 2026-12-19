use serde::{Deserialize, Serialize};

/// Value type for any game setting exposed to Rust or JavaScript.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum SettingValue {
    Bool(bool),
    Number(f64),
    Text(String),
}

/// Kind tag used to build typed JS property descriptors and schemas.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum SettingKind {
    Bool,
    Number,
    Text,
}

/// Metadata describing a single configurable game setting.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct SettingDescriptor {
    pub key: &'static str,
    pub kind: SettingKind,
    pub label: &'static str,
}

/// Standard settings shared by all games; game-specific settings compose with this.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoreSettings {
    pub rendering: bool,
    pub sound: bool,
    pub speed: f64,
}

impl CoreSettings {
    /// Default settings for fast headless backend simulation (rendering & sound off).
    pub fn headless() -> Self {
        Self {
            rendering: false,
            sound: false,
            speed: 1.0,
        }
    }

    /// Default settings for interactive browser play (rendering & sound on).
    pub fn interactive() -> Self {
        Self {
            rendering: true,
            sound: true,
            speed: 1.0,
        }
    }
}

/// Standard setting descriptors common across every game.
pub const CORE_SETTING_DESCRIPTORS: [SettingDescriptor; 3] = [
    SettingDescriptor { key: "rendering", kind: SettingKind::Bool, label: "Rendering" },
    SettingDescriptor { key: "sound", kind: SettingKind::Bool, label: "Sound" },
    SettingDescriptor { key: "speed", kind: SettingKind::Number, label: "Speed" },
];
