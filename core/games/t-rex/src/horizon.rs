use crate::constants::*;
use crate::night_mode::NightMode;
use game_shared::GameRng;

pub const HORIZON_Y: f64 = 127.0 * METERS_PER_PX;
pub const HORIZON_HEIGHT: f64 = 12.0 * METERS_PER_PX;
pub const CLOUD_WIDTH: f64 = 46.0 * METERS_PER_PX;
pub const CLOUD_HEIGHT: f64 = 14.0 * METERS_PER_PX;
const BG_CLOUD_SPEED: f64 = 0.2;
const CLOUD_FREQUENCY: f64 = 0.5;
const MAX_CLOUDS: usize = 6;

#[derive(Debug, Clone)]
pub struct Cloud {
    pub x: f64,
    pub y: f64,
    pub gap: f64,
}

impl Cloud {
    pub fn spawn(rng: &mut GameRng) -> Self {
        Self {
            x: WORLD_WIDTH,
            y: rng.range_f64(30.0 * METERS_PER_PX, 71.0 * METERS_PER_PX),
            gap: rng.range_f64(100.0 * METERS_PER_PX, 400.0 * METERS_PER_PX),
        }
    }
}

/// Decorative ground line, clouds, and night-mode layer in standard meters.
pub struct HorizonVisuals {
    pub line_x: [f64; 2],
    pub line_src_offset: [f64; 2],
    pub clouds: Vec<Cloud>,
    pub night: NightMode,
}

impl HorizonVisuals {
    pub fn new(rng: &mut GameRng) -> Self {
        Self {
            line_x: [0.0, WORLD_WIDTH],
            line_src_offset: [0.0, 600.0],
            clouds: vec![Cloud::spawn(rng)],
            night: NightMode::new(rng),
        }
    }

    pub fn update(&mut self, dt: f64, speed_mps: f64, show_night: bool, rng: &mut GameRng) {
        let inc = speed_mps * dt;
        let idx = if self.line_x[0] <= 0.0 { 0 } else { 1 };
        let other = 1 - idx;
        self.line_x[idx] -= inc;
        self.line_x[other] = self.line_x[idx] + WORLD_WIDTH;
        if self.line_x[idx] <= -WORLD_WIDTH {
            self.line_x[idx] += WORLD_WIDTH * 2.0;
            self.line_x[other] = self.line_x[idx] - WORLD_WIDTH;
            self.line_src_offset[idx] = if rng.next_f64() > 0.5 { 600.0 } else { 0.0 };
        }

        self.night.update(show_night, dt, rng);
        let cloud_dx = BG_CLOUD_SPEED * speed_mps * dt;
        for c in &mut self.clouds {
            c.x -= cloud_dx;
        }
        if let Some(last) = self.clouds.last() {
            if self.clouds.len() < MAX_CLOUDS
                && (WORLD_WIDTH - last.x) > last.gap
                && rng.next_f64() < CLOUD_FREQUENCY
            {
                self.clouds.push(Cloud::spawn(rng));
            }
        } else {
            self.clouds.push(Cloud::spawn(rng));
        }
        self.clouds.retain(|c| c.x + CLOUD_WIDTH > 0.0);
    }

    pub fn reset(&mut self, rng: &mut GameRng) {
        self.line_x = [0.0, WORLD_WIDTH];
        self.night.reset(rng);
    }
}
