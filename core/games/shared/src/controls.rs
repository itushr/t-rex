use serde::{Deserialize, Serialize};

/// Interaction semantics for a game control exposed to humans and AI agents.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ControlKind {
    /// Instantaneous trigger (or press/release pair via active flag).
    Trigger,
    /// Stateful hold control (true = pressed, false = released).
    Hold,
}

/// Metadata describing a named game control action.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct ControlDescriptor {
    pub name: &'static str,
    pub kind: ControlKind,
    pub description: &'static str,
}
