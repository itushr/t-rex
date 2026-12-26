use game_shared::{GameEngine, SettingValue};
use serde_json::Value;
use t_rex::TrexGame;

pub struct GameBlueprint {
    pub canonical_id: &'static str,
    pub default_actions: &'static [&'static str],
    pub allowed_observations: &'static [&'static str],
    pub default_tick_ms: f64,
    pub default_variables_json: &'static str,
    pub default_features_json: &'static str,
    pub default_state_json: &'static str,
    pub default_numeric_state_json: &'static str,
    pub default_state_order: &'static [&'static str],
}

const TREX_FEATURES_JSON: &str = r#"[
  { "name": "speed", "expr": "speed" },
  { "name": "jumping", "expr": "jumping" },
  { "name": "ducking", "expr": "ducking" },
  { "name": "obstacle1_x", "expr": "obstacle1_x" },
  { "name": "obstacle1_y", "expr": "obstacle1_y" },
  { "name": "obstacle1_width", "expr": "obstacle1_width" },
  { "name": "obstacle1_size", "expr": "obstacle1_size" },
  { "name": "obstacle1_type", "expr": "obstacle1_type" },
  { "name": "obstacle1_gap", "expr": "obstacle1_gap" },
  { "name": "obstacle1_dist", "expr": "obstacle1_x < 0 ? -1 : max(0, obstacle1_x - dino_x)" },
  { "name": "obstacle2_x", "expr": "obstacle2_x" },
  { "name": "obstacle2_y", "expr": "obstacle2_y" },
  { "name": "obstacle2_width", "expr": "obstacle2_width" },
  { "name": "obstacle2_size", "expr": "obstacle2_size" },
  { "name": "obstacle2_type", "expr": "obstacle2_type" },
  { "name": "time_to_impact", "expr": "obstacle1_x < 0 || speed <= 0 ? -1 : obstacle1_dist / speed" },
  { "name": "next_gap", "expr": "(obstacle2_x - (obstacle1_x + obstacle1_width)) / speed" }
]"#;

const TREX_DEFAULT_STATE_JSON: &str = r#"[
  {
    "name": "tti_bucket",
    "expr": {
      "discrete": [
        { "when": "obstacle1_x < 0", "value": "none" },
        { "when": "speed > 0 && (max(0, obstacle1_x - dino_x) / speed) < 0.15", "value": "0.15-" },
        { "when": "speed > 0 && (max(0, obstacle1_x - dino_x) / speed) < 0.25", "value": "0.25-" },
        { "when": "speed > 0 && (max(0, obstacle1_x - dino_x) / speed) < 0.35", "value": "0.35-" },
        { "when": "speed > 0 && (max(0, obstacle1_x - dino_x) / speed) < 0.45", "value": "0.45-" }
      ],
      "default": "45/+"
    }
  },
  { "name": "jumping", "expr": "jumping" },
  {
    "name": "obstacle_zone",
    "expr": {
      "discrete": [
        { "when": "obstacle1_x < 0", "value": "none" },
        { "when": "obstacle1_type == 'PTERODACTYL' && obstacle1_y <= 1.1", "value": "air_high" }
      ],
      "default": "ground_low"
    }
  }
]"#;

const TREX_DEFAULT_NUMERIC_STATE_JSON: &str = r#"[
  { "name": "time_to_impact", "expr": "obstacle1_x < 0 || speed <= 0 ? -1 : max(0, obstacle1_x - dino_x) / speed" },
  { "name": "obstacle1_y", "expr": "obstacle1_y" },
  { "name": "obstacle1_width", "expr": "obstacle1_width" },
  { "name": "obstacle1_type_id", "expr": "obstacle1_type_id" },
  { "name": "speed", "expr": "speed" },
  { "name": "dino_y", "expr": "dino_y" },
  { "name": "jumping", "expr": "jumping" },
  { "name": "ducking", "expr": "ducking" },
  { "name": "next_gap", "expr": "obstacle1_x < 0 || obstacle2_x < 0 || speed <= 0 ? -1 : (obstacle2_x - (obstacle1_x + obstacle1_width)) / speed" }
]"#;

const TREX_ALLOWED_OBSERVATIONS: &[&str] = &[
    "speed",
    "distance_ran",
    "score",
    "dino_x",
    "dino_y",
    "dino_vy",
    "jumping",
    "ducking",
    "crashed",
    "obstacle1_x",
    "obstacle1_y",
    "obstacle1_width",
    "obstacle1_height",
    "obstacle1_size",
    "obstacle1_type",
    "obstacle1_type_id",
    "obstacle1_gap",
    "obstacle2_x",
    "obstacle2_y",
    "obstacle2_width",
    "obstacle2_height",
    "obstacle2_size",
    "obstacle2_type",
    "obstacle2_type_id",
];

const TREX_BLUEPRINT: GameBlueprint = GameBlueprint {
    canonical_id: "t-rex",
    default_actions: &["stand", "jump", "duck"],
    allowed_observations: TREX_ALLOWED_OBSERVATIONS,
    default_tick_ms: 10.0,
    default_variables_json: "{}",
    default_features_json: TREX_FEATURES_JSON,
    default_state_json: TREX_DEFAULT_STATE_JSON,
    default_numeric_state_json: TREX_DEFAULT_NUMERIC_STATE_JSON,
    default_state_order: &["tti_bucket", "jumping", "obstacle_zone"],
};

/// Normalizes a game identifier or alias to a supported canonical game ID.
pub fn normalize_game_id(raw: &str) -> Option<&'static str> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "t-rex" | "trex" | "dino" | "chrome t-rex runner" => Some("t-rex"),
        _ => None,
    }
}

/// Resolves the static simulation blueprint for a supported game.
pub fn resolve_blueprint(game_id: &str) -> Option<&'static GameBlueprint> {
    match normalize_game_id(game_id)? {
        "t-rex" => Some(&TREX_BLUEPRINT),
        _ => None,
    }
}

/// Instantiates a headless `GameEngine` and applies saved game config settings safely.
pub fn build_headless_game(
    blueprint: &GameBlueprint,
    config: &Value,
    seed: Option<u64>,
) -> Result<Box<dyn GameEngine>, String> {
    let mut game: Box<dyn GameEngine> = match blueprint.canonical_id {
        "t-rex" => Box::new(TrexGame::new(t_rex::TrexSettings::headless(), seed)),
        other => return Err(format!("Unsupported game '{other}'")),
    };

    let raw_settings = config
        .get("gameSettings")
        .or_else(|| config.get("gameConfig"))
        .and_then(Value::as_object);

    if let Some(map) = raw_settings {
        for (key, val) in map {
            // Never allow untrusted config to enable rendering or sound in headless simulation.
            if key == "rendering" || key == "sound" {
                continue;
            }
            let setting = match val {
                Value::Bool(b) => Some(SettingValue::Bool(*b)),
                Value::Number(n) => n
                    .as_f64()
                    .filter(|f| f.is_finite())
                    .map(SettingValue::Number),
                Value::String(s) if s.len() <= 128 => Some(SettingValue::Text(s.clone())),
                _ => None,
            };
            if let Some(sv) = setting {
                let _ = game.set_setting(key, sv);
            }
        }
    }

    // Explicitly enforce headless invariants after applying user config.
    let _ = game.set_setting("rendering", SettingValue::Bool(false));
    let _ = game.set_setting("sound", SettingValue::Bool(false));

    Ok(game)
}
