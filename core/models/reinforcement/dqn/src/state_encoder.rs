use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Deterministic fixed-width state encoder mapping `|`-separated RL `stateKey` strings
/// into dense `f32` vectors of length `input_dim`.
///
/// Identical encoding rules are replicated in TypeScript (`onnxDqnRunner.ts`) and in
/// the backend simulation sandbox so ONNX inference matches training bit-for-bit.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DqnStateEncoder {
    pub input_dim: usize,
    #[serde(default)]
    pub numeric_slots: BTreeMap<usize, usize>,
    #[serde(default)]
    pub token_slots: BTreeMap<String, usize>,
    #[serde(default)]
    pub next_free: usize,
}

impl DqnStateEncoder {
    pub fn new(input_dim: usize) -> Self {
        Self {
            input_dim: input_dim.clamp(4, 256),
            numeric_slots: BTreeMap::new(),
            token_slots: BTreeMap::new(),
            next_free: 0,
        }
    }

    pub fn clear(&mut self) {
        self.numeric_slots.clear();
        self.token_slots.clear();
        self.next_free = 0;
    }

    /// Encodes `state_key` while dynamically assigning feature slots for newly seen tokens.
    pub fn encode_mut(&mut self, state_key: &str) -> Vec<f32> {
        let mut vec = vec![0.0f32; self.input_dim];
        for (slot_idx, raw_tok) in state_key.split('|').enumerate() {
            let tok = raw_tok.trim();
            if tok.is_empty() {
                continue;
            }
            if let Some(num) = parse_bool_or_number(tok) {
                let feat_idx = self.get_or_alloc_numeric(slot_idx);
                vec[feat_idx] = num;
            } else {
                let key = format!("{slot_idx}:{tok}");
                let feat_idx = self.get_or_alloc_token(&key);
                vec[feat_idx] = 1.0;
            }
        }
        vec
    }

    /// Pure read-only encoding using already-assigned slots (used for ONNX/test inference).
    pub fn encode_readonly(&self, state_key: &str) -> Vec<f32> {
        let mut vec = vec![0.0f32; self.input_dim];
        if self.input_dim == 0 {
            return vec;
        }
        for (slot_idx, raw_tok) in state_key.split('|').enumerate() {
            let tok = raw_tok.trim();
            if tok.is_empty() {
                continue;
            }
            if let Some(num) = parse_bool_or_number(tok) {
                if let Some(&feat_idx) = self.numeric_slots.get(&slot_idx) {
                    if feat_idx < self.input_dim {
                        vec[feat_idx] = num;
                    }
                } else if self.next_free >= self.input_dim {
                    let h = fnv1a_32(&format!("num:{slot_idx}")) as usize % self.input_dim;
                    vec[h] = num;
                }
            } else {
                let key = format!("{slot_idx}:{tok}");
                if let Some(&feat_idx) = self.token_slots.get(&key) {
                    if feat_idx < self.input_dim {
                        vec[feat_idx] = 1.0;
                    }
                } else if self.next_free >= self.input_dim {
                    let h = fnv1a_32(&key) as usize % self.input_dim;
                    vec[h] = 1.0;
                }
            }
        }
        vec
    }

    fn get_or_alloc_numeric(&mut self, slot_idx: usize) -> usize {
        if let Some(&idx) = self.numeric_slots.get(&slot_idx) {
            return idx;
        }
        let idx = if self.next_free < self.input_dim {
            let assigned = self.next_free;
            self.next_free += 1;
            assigned
        } else {
            fnv1a_32(&format!("num:{slot_idx}")) as usize % self.input_dim
        };
        self.numeric_slots.insert(slot_idx, idx);
        idx
    }

    fn get_or_alloc_token(&mut self, key: &str) -> usize {
        if let Some(&idx) = self.token_slots.get(key) {
            return idx;
        }
        let idx = if self.next_free < self.input_dim {
            let assigned = self.next_free;
            self.next_free += 1;
            assigned
        } else {
            fnv1a_32(key) as usize % self.input_dim
        };
        self.token_slots.insert(key.to_string(), idx);
        idx
    }
}

fn parse_bool_or_number(tok: &str) -> Option<f32> {
    if tok.eq_ignore_ascii_case("true") {
        return Some(1.0);
    }
    if tok.eq_ignore_ascii_case("false") {
        return Some(-1.0);
    }
    let v = tok.parse::<f64>().ok()?;
    if !v.is_finite() {
        return None;
    }
    // Smooth softsign normalization to (-1, 1)
    Some((v / (1.0 + v.abs())) as f32)
}

pub fn fnv1a_32(s: &str) -> u32 {
    let mut hash: u32 = 0x811c_9dc5;
    for &b in s.as_bytes() {
        hash ^= b as u32;
        hash = hash.wrapping_mul(0x0100_0193);
    }
    hash
}
