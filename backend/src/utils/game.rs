use serde_json::{Map, Value};

const SUPPORTED_GAMES: &[&str] = &["flappy-bird", "pacman", "t-rex"];

pub fn normalize_game_name(game: Option<&str>) -> Result<String, String> {
    let raw = game.unwrap_or("").trim().to_lowercase().replace('_', "-");
    let normalized = match raw.as_str() {
        "dino" | "trex" | "t-rex" => "t-rex",
        "flappybird" | "flappy" | "flappy-bird" => "flappy-bird",
        "pacman" | "pac-man" => "pacman",
        other => other,
    };

    if SUPPORTED_GAMES.contains(&normalized) {
        Ok(normalized.to_string())
    } else {
        Err(format!(
            "Unsupported game '{}'. Supported games: {}",
            game.unwrap_or(""),
            SUPPORTED_GAMES.join(", ")
        ))
    }
}

pub fn infer_game_name(
    samples: &[Map<String, Value>],
    explicit_game: Option<&str>,
) -> Result<String, String> {
    if let Some(g) = explicit_game {
        if !g.trim().is_empty() {
            return normalize_game_name(Some(g));
        }
    }
    let Some(first) = samples.first() else {
        return Ok("t-rex".to_string());
    };
    if first.contains_key("bird_y") {
        return Ok("flappy-bird".to_string());
    }
    if first.contains_key("pacman_tile_x")
        || first.contains_key("pacman_x")
        || first.contains_key("closest_egg_distance")
        || first.contains_key("ghost1_shortest_distance")
    {
        return Ok("pacman".to_string());
    }
    Ok("t-rex".to_string())
}
