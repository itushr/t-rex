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
                        if let Some(reply) = dispatch_client_text(
                            &state,
                            &connection_id,
                            user_id.as_deref(),
                            &text,
                        ) {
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

fn dispatch_client_text(
    state: &AppState,
    connection_id: &str,
    user_id: Option<&str>,
    raw: &str,
) -> Option<ServerMessage> {
    let msg: ClientMessage = match serde_json::from_str(raw) {
        Ok(m) => m,
        Err(_) => return Some(ServerMessage::error(None, "Invalid JSON message")),
    };

    match msg.msg_type.as_str() {
        "ping" => Some(ServerMessage::pong(msg.id)),
        "train.abort" => {
            let job_id = msg
                .payload
                .get("job_id")
                .and_then(serde_json::Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty());
            let Some(job_id) = job_id else {
                return Some(ServerMessage::error(msg.id, "job_id is required"));
            };
            let ok = state
                .train_jobs
                .cancel(job_id, user_id, Some(connection_id));
            Some(ServerMessage::reply(
                "train.abort.ack",
                msg.id,
                serde_json::json!({ "ok": ok, "job_id": job_id }),
            ))
        }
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

#[cfg(test)]
mod tests {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    use crate::app::AppState;
    use crate::config::env::AppConfig;
    use crate::ws::hub::WsHub;
    use crate::apis::models::train_jobs::TrainJobRegistry;

    #[tokio::test]
    async fn api_ws_upgrades_with_101() {
        let state = AppState {
            config: AppConfig {
                port: 0,
                database_url: String::new(),
                jwt_secret: "test-secret".into(),
                cors_origins: vec![],
            },
            db: Err("test".into()),
            r2: Err("test".into()),
            ws_hub: WsHub::new(),
            train_jobs: TrainJobRegistry::new(),
        };
        let app = crate::routes::create_routes().with_state(state);
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();

        let server = tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });

        let mut stream = tokio::net::TcpStream::connect(addr).await.unwrap();
        let req = format!(
            "GET /api/ws HTTP/1.1\r\n\
             Host: {addr}\r\n\
             Upgrade: websocket\r\n\
             Connection: Upgrade\r\n\
             Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\
             Sec-WebSocket-Version: 13\r\n\r\n"
        );
        stream.write_all(req.as_bytes()).await.unwrap();

        let mut buf = [0u8; 512];
        let n = stream.read(&mut buf).await.unwrap();
        let head = String::from_utf8_lossy(&buf[..n]);
        assert!(
            head.starts_with("HTTP/1.1 101"),
            "Expected HTTP 101 Switching Protocols, got:\n{head}"
        );

        server.abort();
    }
}
