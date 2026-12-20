use crate::types::Transition;
use std::collections::VecDeque;

/// Generalized N-step return buffer shared across temporal-difference RL agents.
#[derive(Debug, Clone)]
pub struct NStepBuffer {
    buffer: VecDeque<Transition>,
    pub n: usize,
    pub gamma: f64,
}

impl NStepBuffer {
    pub fn new(n: usize, gamma: f64) -> Self {
        Self {
            buffer: VecDeque::with_capacity(n.max(1) + 1),
            n: n.max(1),
            gamma,
        }
    }

    pub fn add(&mut self, t: Transition) -> Option<Transition> {
        self.buffer.push_back(t);
        if self.buffer.len() >= self.n {
            self.buffer.pop_front()
        } else {
            None
        }
    }

    pub fn compute_return(&self, base: &Transition, bootstrap_value: f64) -> f64 {
        let mut g = base.reward;
        let mut disc = self.gamma;
        for t in &self.buffer {
            g += disc * t.reward;
            disc *= self.gamma;
        }
        let last_done = self.buffer.back().map(|t| t.done).unwrap_or(false);
        if !base.done && !last_done {
            g += disc * bootstrap_value;
        }
        round4(g)
    }

    pub fn flush_terminal(
        &mut self,
        terminal_reward: f64,
        drop_dead_frame: bool,
    ) -> Vec<(String, String, f64)> {
        if self.buffer.is_empty() {
            return Vec::new();
        }
        if drop_dead_frame && self.buffer.len() > 1 {
            self.buffer.pop_back();
        }
        if let Some(last) = self.buffer.back_mut() {
            last.reward = terminal_reward;
            last.done = true;
        }
        let len = self.buffer.len();
        let mut updates = Vec::with_capacity(len);
        for i in 0..len {
            let mut g = 0.0;
            let mut disc = 1.0;
            for k in i..len {
                g += disc * self.buffer[k].reward;
                disc *= self.gamma;
            }
            updates.push((self.buffer[i].state.clone(), self.buffer[i].action.clone(), round4(g)));
        }
        self.buffer.clear();
        updates
    }

    pub fn clear(&mut self) {
        self.buffer.clear();
    }
}

pub fn round4(val: f64) -> f64 {
    (val * 10_000.0).round() / 10_000.0
}
