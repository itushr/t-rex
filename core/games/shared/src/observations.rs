use serde::{Deserialize, Serialize};

/// Raw feature value exposed by a game's observation state.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ObservationValue {
    Number(f64),
    Bool(bool),
    Text(String),
}

/// Single named observation field.
#[derive(Debug, Clone, Serialize)]
pub struct ObservationEntry {
    pub key: &'static str,
    pub value: ObservationValue,
}

/// Ordered collection of raw game observation features.
#[derive(Debug, Clone, Default, Serialize)]
pub struct ObservationMap {
    pub entries: Vec<ObservationEntry>,
}

impl ObservationMap {
    /// Creates an empty observation map with preallocated capacity.
    pub fn with_capacity(cap: usize) -> Self {
        Self {
            entries: Vec::with_capacity(cap),
        }
    }

    /// Appends a numeric observation field.
    pub fn push_number(&mut self, key: &'static str, v: f64) {
        self.entries.push(ObservationEntry {
            key,
            value: ObservationValue::Number(v),
        });
    }

    /// Appends a boolean observation field.
    pub fn push_bool(&mut self, key: &'static str, v: bool) {
        self.entries.push(ObservationEntry {
            key,
            value: ObservationValue::Bool(v),
        });
    }

    /// Appends a categorical/text observation field.
    pub fn push_text(&mut self, key: &'static str, v: impl Into<String>) {
        self.entries.push(ObservationEntry {
            key,
            value: ObservationValue::Text(v.into()),
        });
    }
}
