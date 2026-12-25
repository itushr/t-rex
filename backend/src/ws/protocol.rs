use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

/// Standardized client-to-server WebSocket JSON message envelope.
#[derive(Debug, Clone, Deserialize)]
pub struct ClientMessage {
    #[serde(rename = "type")]
    pub msg_type: String,
    #[serde(default)]
    pub id: Option<String>,
    #[serde(default)]
    pub payload: Value,
}

/// Standardized server-to-client WebSocket JSON message envelope.
#[derive(Debug, Clone, Serialize)]
pub struct ServerMessage {
    #[serde(rename = "type")]
    pub msg_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    pub payload: Value,
}

impl ServerMessage {
    pub fn new(msg_type: impl Into<String>, payload: Value) -> Self {
        Self {
            msg_type: msg_type.into(),
            id: None,
            payload,
        }
    }

    pub fn reply(msg_type: impl Into<String>, id: Option<String>, payload: Value) -> Self {
        Self {
            msg_type: msg_type.into(),
            id,
            payload,
        }
    }

    pub fn connected(connection_id: &str, user_id: Option<&str>) -> Self {
        Self::new(
            "connected",
            json!({
                "connection_id": connection_id,
                "user_id": user_id,
                "timestamp": Utc::now().to_rfc3339(),
            }),
        )
    }

    pub fn pong(id: Option<String>) -> Self {
        Self::reply(
            "pong",
            id,
            json!({
                "timestamp": Utc::now().to_rfc3339(),
            }),
        )
    }

    pub fn error(id: Option<String>, detail: impl Into<String>) -> Self {
        Self::reply("error", id, json!({ "detail": detail.into() }))
    }
}
