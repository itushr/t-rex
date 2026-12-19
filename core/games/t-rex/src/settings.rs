use game_shared::{
    CORE_SETTING_DESCRIPTORS, CoreSettings, SettingDescriptor, SettingKind, SettingValue,
};
use serde::{Deserialize, Serialize};

/// T-Rex specific settings composing with `CoreSettings`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrexSettings {
    pub core: CoreSettings,
    pub cactus: bool,
    pub bird: bool,
    pub night_mode: bool,
}

impl TrexSettings {
    pub fn headless() -> Self {
        Self {
            core: CoreSettings::headless(),
            cactus: true,
            bird: true,
            night_mode: true,
        }
    }

    pub fn interactive() -> Self {
        Self {
            core: CoreSettings::interactive(),
            cactus: true,
            bird: true,
            night_mode: true,
        }
    }

    pub fn schema() -> Vec<SettingDescriptor> {
        let mut out = CORE_SETTING_DESCRIPTORS.to_vec();
        out.extend_from_slice(&[
            SettingDescriptor { key: "cactus", kind: SettingKind::Bool, label: "Cactus" },
            SettingDescriptor { key: "bird", kind: SettingKind::Bool, label: "Bird" },
            SettingDescriptor { key: "nightMode", kind: SettingKind::Bool, label: "Night Mode" },
        ]);
        out
    }

    pub fn get(&self, key: &str) -> Option<SettingValue> {
        match key {
            "rendering" => Some(SettingValue::Bool(self.core.rendering)),
            "sound" => Some(SettingValue::Bool(self.core.sound)),
            "speed" => Some(SettingValue::Number(self.core.speed)),
            "cactus" => Some(SettingValue::Bool(self.cactus)),
            "bird" => Some(SettingValue::Bool(self.bird)),
            "nightMode" | "night_mode" => Some(SettingValue::Bool(self.night_mode)),
            _ => None,
        }
    }

    pub fn set(&mut self, key: &str, value: SettingValue) -> Result<(), String> {
        match (key, value) {
            ("rendering", SettingValue::Bool(v)) => self.core.rendering = v,
            ("sound", SettingValue::Bool(v)) => self.core.sound = v,
            ("speed", SettingValue::Number(v)) => self.core.speed = v.clamp(0.1, 10.0),
            ("cactus", SettingValue::Bool(v)) => self.cactus = v,
            ("bird", SettingValue::Bool(v)) => self.bird = v,
            ("nightMode" | "night_mode", SettingValue::Bool(v)) => self.night_mode = v,
            _ => return Err(format!("Invalid setting or type for '{key}'")),
        }
        Ok(())
    }
}
