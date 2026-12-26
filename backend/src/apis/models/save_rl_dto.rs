use chrono::{DateTime, Utc};
use serde::Deserialize;
use serde_json::{json, Map, Value};

#[derive(Debug, Deserialize)]
pub struct SaveRlModelBody {
    pub game: Option<String>,
    pub game_id: Option<String>,
    pub model: Option<String>,
    pub model_type: Option<String>,
    pub display_name: Option<String>,
    pub model_name: Option<String>,
    pub list: Option<bool>,
    pub policy: Value,
    pub config: Option<Value>,
    pub game_config: Option<Value>,
    pub model_config: Option<Value>,
    pub states: Option<Value>,
    pub variables: Option<Value>,
    pub rewards: Option<Value>,
    pub actions: Option<Vec<String>>,
    pub features: Option<Vec<String>>,
    pub tries: Option<u64>,
}

pub fn normalize_slug(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim().to_lowercase();
    if trimmed.is_empty() || trimmed.len() > 64 { return None; }
    if !trimmed.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_')) { return None; }
    Some(trimmed)
}

pub fn build_rl_config(body: &SaveRlModelBody, model_id: &str) -> Value {
    let mut map = match &body.config {
        Some(Value::Object(obj)) => obj.clone(),
        _ => Map::new(),
    };
    map.entry("model").or_insert_with(|| json!(model_id));
    if let Some(v) = &body.model_type { map.entry("modelType").or_insert_with(|| json!(v)); }
    if let Some(v) = &body.game_config { map.entry("gameConfig").or_insert_with(|| v.clone()); }
    if let Some(v) = &body.model_config { map.entry("modelConfig").or_insert_with(|| v.clone()); }
    if let Some(v) = &body.states { map.entry("states").or_insert_with(|| v.clone()); }
    if let Some(v) = &body.variables { map.entry("variables").or_insert_with(|| v.clone()); }
    if let Some(v) = &body.rewards { map.entry("rewards").or_insert_with(|| v.clone()); }
    if let Some(v) = &body.actions { map.entry("actions").or_insert_with(|| json!(v)); }
    if let Some(v) = &body.features { map.entry("features").or_insert_with(|| json!(v)); }
    if let Some(v) = body.tries { map.entry("tries").or_insert_with(|| json!(v)); }
    Value::Object(map)
}

pub fn resolve_display_name(body: &SaveRlModelBody, model_id: &str, game_id: &str) -> String {
    let raw = body.display_name.as_deref().or(body.model_name.as_deref()).unwrap_or("").trim();
    if raw.is_empty() { format!("{model_id}_{game_id}_{}", Utc::now().timestamp()) } else { raw.chars().take(128).collect() }
}

pub fn build_saved_response(
    id: &str, user_id: &str, display_name: &str, list: bool, game: &str,
    config: Value, key: &str, timestamp: DateTime<Utc>, token: Option<String>,
) -> Value {
    let mut payload = json!({
        "id": id, "user_id": user_id, "display_name": display_name, "list": list,
        "game": game, "type": "model", "config": config, "key": key, "timestamp": timestamp,
    });
    if let (Some(tok), Some(obj)) = (token, payload.as_object_mut()) {
        obj.insert("token".into(), Value::String(tok));
    }
    payload
}
