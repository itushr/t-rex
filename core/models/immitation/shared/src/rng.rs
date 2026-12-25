/// Fast deterministic PRNG for supervised sampling & tie-breaking in native Rust and WASM.
#[derive(Debug, Clone)]
pub struct ImitationRng {
    state: u64,
}

impl ImitationRng {
    pub fn from_seed(seed: u64) -> Self {
        let state = if seed == 0 { 0x9E37_79B9_7F4A_7C15 } else { seed };
        Self { state }
    }

    pub fn from_entropy() -> Self {
        Self::from_seed(platform_seed())
    }

    pub fn next_u64(&mut self) -> u64 {
        let mut x = self.state;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.state = x;
        x
    }

    pub fn next_f64(&mut self) -> f64 {
        let bits = self.next_u64() >> 11;
        (bits as f64) * (1.0 / ((1u64 << 53) as f64))
    }

    pub fn choose_index(&mut self, len: usize) -> usize {
        if len <= 1 { 0 } else { (self.next_u64() as usize) % len }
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
