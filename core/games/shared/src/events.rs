use serde::{Deserialize, Serialize};

/// Typed payload value attached to a game event.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum EventValue {
    Bool(bool),
    Number(f64),
    Text(String),
}

/// A named key-value attribute on a game event.
#[derive(Debug, Clone, Serialize)]
pub struct EventField {
    pub key: &'static str,
    pub value: EventValue,
}

/// Discrete event emitted by a game step or lifecycle transition (useful for RL rewards).
#[derive(Debug, Clone, Serialize)]
pub struct GameEvent {
    pub name: &'static str,
    pub value: f64,
    pub fields: Vec<EventField>,
}

impl GameEvent {
    /// Creates an event with a primary numeric magnitude/count.
    pub fn new(name: &'static str, value: f64) -> Self {
        Self {
            name,
            value,
            fields: Vec::new(),
        }
    }

    /// Attaches a named metadata field to the event.
    pub fn with_field(mut self, key: &'static str, value: EventValue) -> Self {
        self.fields.push(EventField { key, value });
        self
    }
}

/// Buffer collecting game events until consumed by Rust or dispatched to JS listeners.
#[derive(Debug, Default)]
pub struct EventQueue {
    events: Vec<GameEvent>,
}

impl EventQueue {
    /// Pushes a new event into the queue.
    pub fn push(&mut self, event: GameEvent) {
        self.events.push(event);
    }

    /// Drains all queued events in emission order.
    pub fn drain(&mut self) -> Vec<GameEvent> {
        std::mem::take(&mut self.events)
    }

    /// Clears all pending events without returning them.
    pub fn clear(&mut self) {
        self.events.clear();
    }
}
