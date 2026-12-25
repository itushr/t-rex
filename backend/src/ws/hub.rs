use std::collections::HashMap;
use std::sync::{Arc, RwLock};

use tokio::sync::mpsc;
use uuid::Uuid;

use crate::ws::protocol::ServerMessage;

const OUTBOUND_CHANNEL_CAPACITY: usize = 64;

struct ConnectionEntry {
    user_id: Option<String>,
    tx: mpsc::Sender<ServerMessage>,
}

/// Thread-safe registry of active WebSocket connections with bounded outbound queues.
#[derive(Clone, Default)]
pub struct WsHub {
    inner: Arc<RwLock<HashMap<String, ConnectionEntry>>>,
}

impl WsHub {
    pub fn new() -> Self {
        Self::default()
    }

    /// Registers a new WebSocket connection and returns `(connection_id, outbound_rx)`.
    pub fn register(&self, user_id: Option<String>) -> (String, mpsc::Receiver<ServerMessage>) {
        let connection_id = Uuid::new_v4().simple().to_string();
        let (tx, rx) = mpsc::channel(OUTBOUND_CHANNEL_CAPACITY);
        if let Ok(mut guard) = self.inner.write() {
            guard.insert(connection_id.clone(), ConnectionEntry { user_id, tx });
        }
        (connection_id, rx)
    }

    /// Removes a closed connection from the registry.
    pub fn unregister(&self, connection_id: &str) {
        if let Ok(mut guard) = self.inner.write() {
            guard.remove(connection_id);
        }
    }

    /// Enqueues a message for a specific connection ID (non-blocking).
    pub fn send_to_connection(&self, connection_id: &str, msg: ServerMessage) -> bool {
        let guard = match self.inner.read() {
            Ok(g) => g,
            Err(_) => return false,
        };
        guard
            .get(connection_id)
            .map(|entry| entry.tx.try_send(msg).is_ok())
            .unwrap_or(false)
    }

    /// Enqueues a message for every active connection belonging to `user_id`.
    pub fn send_to_user(&self, user_id: &str, msg: ServerMessage) -> usize {
        let guard = match self.inner.read() {
            Ok(g) => g,
            Err(_) => return 0,
        };
        let mut delivered = 0;
        for entry in guard.values() {
            if entry.user_id.as_deref() == Some(user_id) && entry.tx.try_send(msg.clone()).is_ok()
            {
                delivered += 1;
            }
        }
        delivered
    }

    /// Enqueues a message for all currently connected WebSocket clients.
    pub fn broadcast(&self, msg: ServerMessage) -> usize {
        let guard = match self.inner.read() {
            Ok(g) => g,
            Err(_) => return 0,
        };
        let mut delivered = 0;
        for entry in guard.values() {
            if entry.tx.try_send(msg.clone()).is_ok() {
                delivered += 1;
            }
        }
        delivered
    }

    pub fn connection_count(&self) -> usize {
        self.inner.read().map(|g| g.len()).unwrap_or(0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn registers_routes_and_unregisters_connections() {
        let hub = WsHub::new();
        let (id1, mut rx1) = hub.register(Some("user_a".into()));
        let (id2, mut rx2) = hub.register(Some("user_b".into()));
        assert_eq!(hub.connection_count(), 2);

        assert!(hub.send_to_connection(&id1, ServerMessage::new("hello", json!({ "n": 1 }))));
        assert_eq!(rx1.try_recv().unwrap().msg_type, "hello");
        assert!(rx2.try_recv().is_err());

        assert_eq!(
            hub.send_to_user("user_b", ServerMessage::new("notice", json!({}))),
            1
        );
        assert_eq!(rx2.try_recv().unwrap().msg_type, "notice");

        assert_eq!(hub.broadcast(ServerMessage::new("all", json!({}))), 2);
        assert_eq!(rx1.try_recv().unwrap().msg_type, "all");
        assert_eq!(rx2.try_recv().unwrap().msg_type, "all");

        hub.unregister(&id1);
        hub.unregister(&id2);
        assert_eq!(hub.connection_count(), 0);
    }
}
