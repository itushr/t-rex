use std::time::Duration;

use axum::{
    extract::{
        State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    response::IntoResponse,
};
use tracing::debug;

use crate::app::AppState;
use crate::middleware::auth::OptionalAuthUser;
use crate::ws::protocol::{ClientMessage, ServerMessage};

const MAX_WS_MESSAGE_BYTES: usize = 1024 * 1024; // 1 MiB
const HEARTBEAT_INTERVAL: Duration = Duration::from_secs(30);

/// HTTP upgrade handler for `/api/ws`.
pub async fn ws_upgrade(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
    auth: OptionalAuthUser,
) -> impl IntoResponse {
    ws.max_message_size(MAX_WS_MESSAGE_BYTES)
        .max_frame_size(MAX_WS_MESSAGE_BYTES)
        .on_upgrade(move |socket| handle_socket(socket, state, auth.user_id))
}

async fn handle_socket(mut socket: WebSocket, state: AppState, user_id: Option<String>) {
    let (connection_id, mut outbound_rx) = state.ws_hub.register(user_id.clone());
    debug!(%connection_id, ?user_id, "ws client connected");

    let hello = ServerMessage::connected(&connection_id, user_id.as_deref());
    if send_json(&mut socket, &hello).await.is_err() {
        state.ws_hub.unregister(&connection_id);
        return;
    }

    let mut heartbeat = tokio::time::interval(HEARTBEAT_INTERVAL);
    heartbeat.tick().await; // consume immediate initial tick

    loop {
        tokio::select! {
            _ = heartbeat.tick() => {
                if socket.send(Message::Ping(Vec::new().into())).await.is_err() {
                    break;
                }
            }
            maybe_out = outbound_rx.recv() => {
                let Some(out_msg) = maybe_out else {
                    break;
                };
                if send_json(&mut socket, &out_msg).await.is_err() {
                    break;
                }
            }
            maybe_in = socket.recv() => {
                let Some(Ok(frame)) = maybe_in else {
                    break;
                };
                match frame {
                    Message::Text(text) => {
                        if let Some(reply) = dispatch_client_text(&text) {
                            if send_json(&mut socket, &reply).await.is_err() {
                                break;
                            }
                        }
                    }
                    Message::Ping(bytes) => {
                        if socket.send(Message::Pong(bytes)).await.is_err() {
                            break;
                        }
                    }
                    Message::Pong(_) => {}
                    Message::Close(_) => break,
                    Message::Binary(_) => {
                        let err = ServerMessage::error(None, "Binary frames are not supported");
                        if send_json(&mut socket, &err).await.is_err() {
                            break;
                        }
                    }
                }
            }
        }
    }

    state.ws_hub.unregister(&connection_id);
    debug!(%connection_id, "ws client disconnected");
}

fn dispatch_client_text(raw: &str) -> Option<ServerMessage> {
    let msg: ClientMessage = match serde_json::from_str(raw) {
        Ok(m) => m,
        Err(_) => return Some(ServerMessage::error(None, "Invalid JSON message")),
    };

    match msg.msg_type.as_str() {
        "ping" => Some(ServerMessage::pong(msg.id)),
        other => Some(ServerMessage::error(
            msg.id,
            format!("Unsupported message type '{other}'"),
        )),
    }
}

async fn send_json(socket: &mut WebSocket, msg: &ServerMessage) -> Result<(), axum::Error> {
    let text = serde_json::to_string(msg).unwrap_or_else(|_| {
        r#"{"type":"error","payload":{"detail":"Failed to serialize message"}}"#.to_string()
    });
    socket.send(Message::Text(text.into())).await
}
