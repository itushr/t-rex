use rl_shared::RlRng;

#[derive(Debug, Clone)]
pub struct ReplayItem {
    pub state: Vec<f32>,
    pub action_idx: usize,
    pub reward: f32,
    pub next_state: Vec<f32>,
    pub next_valid_mask: Vec<bool>,
    pub done: bool,
}

#[derive(Debug, Clone)]
pub struct ReplayBuffer {
    capacity: usize,
    items: Vec<ReplayItem>,
    cursor: usize,
}

impl ReplayBuffer {
    pub fn new(capacity: usize) -> Self {
        let cap = capacity.clamp(64, 50_000);
        Self {
            capacity: cap,
            items: Vec::with_capacity(cap.min(4096)),
            cursor: 0,
        }
    }

    pub fn set_capacity(&mut self, capacity: usize) {
        let cap = capacity.clamp(64, 50_000);
        self.capacity = cap;
        if self.items.len() > cap {
            self.items.truncate(cap);
            self.cursor %= cap;
        }
    }

    pub fn push(&mut self, item: ReplayItem) {
        if self.items.len() < self.capacity {
            self.items.push(item);
        } else {
            self.items[self.cursor] = item;
            self.cursor = (self.cursor + 1) % self.capacity;
        }
    }

    pub fn len(&self) -> usize {
        self.items.len()
    }

    pub fn is_empty(&self) -> bool {
        self.items.is_empty()
    }

    pub fn clear(&mut self) {
        self.items.clear();
        self.cursor = 0;
    }

    pub fn sample_indices(&self, batch_size: usize, rng: &mut RlRng) -> Vec<usize> {
        let n = self.items.len();
        if n == 0 {
            return Vec::new();
        }
        let k = batch_size.min(n);
        let mut out = Vec::with_capacity(k);
        for _ in 0..k {
            out.push(rng.choose_index(n));
        }
        out
    }

    pub fn get(&self, idx: usize) -> Option<&ReplayItem> {
        self.items.get(idx)
    }
}
