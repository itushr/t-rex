/// Deterministic, fast PRNG suitable for native simulations and WASM.
#[derive(Debug, Clone)]
pub struct GameRng {
    state: u64,
}

impl GameRng {
    /// Creates a new generator from an explicit seed (non-zero fallback).
    pub fn from_seed(seed: u64) -> Self {
        let state = if seed == 0 { 0x9E37_79B9_7F4A_7C15 } else { seed };
        Self { state }
    }

    /// Creates a generator seeded from platform entropy (system clock or JS Math.random).
    pub fn from_entropy() -> Self {
        Self::from_seed(platform_seed())
    }

    /// Returns a pseudo-random `u64`.
    pub fn next_u64(&mut self) -> u64 {
        let mut x = self.state;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.state = x;
        x
    }

    /// Returns a float in `[0.0, 1.0)`.
    pub fn next_f64(&mut self) -> f64 {
        let bits = self.next_u64() >> 11;
        (bits as f64) * (1.0 / ((1u64 << 53) as f64))
    }

    /// Returns an integer uniformly distributed in `[min, max]` inclusive.
    pub fn range_i32(&mut self, min: i32, max: i32) -> i32 {
        if max <= min {
            return min;
        }
        let span = (max - min + 1) as u64;
        min + (self.next_u64() % span) as i32
    }

    /// Returns a float uniformly distributed in `[min, max)`.
    pub fn range_f64(&mut self, min: f64, max: f64) -> f64 {
        min + self.next_f64() * (max - min)
    }
}

#[cfg(target_arch = "wasm32")]
fn platform_seed() -> u64 {
    let r = js_sys::Math::random();
    let t = js_sys::Date::now();
    (r * (u64::MAX as f64)) as u64 ^ (t as u64).wrapping_mul(0x517C_C1B7_2722_0A95)
}

#[cfg(not(target_arch = "wasm32"))]
fn platform_seed() -> u64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0x9E37_79B9_7F4A_7C15)
}
