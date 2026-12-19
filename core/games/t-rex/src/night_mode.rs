use crate::constants::{METERS_PER_PX, REF_FPS, WORLD_WIDTH};
use game_shared::GameRng;

pub const MOON_WIDTH: f64 = 20.0 * METERS_PER_PX;
pub const MOON_HEIGHT: f64 = 40.0 * METERS_PER_PX;
pub const STAR_SIZE: f64 = 9.0 * METERS_PER_PX;
pub const MOON_PHASES: [f64; 7] = [140.0, 120.0, 100.0, 60.0, 40.0, 20.0, 0.0];
const FADE_PER_SEC: f64 = 0.035 * REF_FPS;
const MOON_SPEED: f64 = 0.25 * REF_FPS * METERS_PER_PX;
const STAR_SPEED: f64 = 0.30 * REF_FPS * METERS_PER_PX;
const STAR_MAX_Y: f64 = 70.0 * METERS_PER_PX;

#[derive(Debug, Clone)]
pub struct Star {
    pub x: f64,
    pub y: f64,
    pub index: usize,
}

#[derive(Debug, Clone)]
pub struct NightMode {
    pub x: f64,
    pub y: f64,
    pub current_phase: usize,
    pub opacity: f64,
    pub stars: Vec<Star>,
    pub draw_stars: bool,
}

impl NightMode {
    pub fn new(rng: &mut GameRng) -> Self {
        let mut nm = Self {
            x: WORLD_WIDTH - 50.0 * METERS_PER_PX,
            y: 30.0 * METERS_PER_PX,
            current_phase: 0,
            opacity: 0.0,
            stars: Vec::new(),
            draw_stars: false,
        };
        nm.place_stars(rng);
        nm
    }

    pub fn update(&mut self, active: bool, dt: f64, rng: &mut GameRng) {
        if active && self.opacity == 0.0 {
            self.current_phase = (self.current_phase + 1) % MOON_PHASES.len();
        }
        if active && self.opacity < 1.0 {
            self.opacity = (self.opacity + FADE_PER_SEC * dt).min(1.0);
        } else if !active && self.opacity > 0.0 {
            self.opacity = (self.opacity - FADE_PER_SEC * dt).max(0.0);
        }
        if self.opacity > 0.0 {
            self.x = wrap_x(self.x, MOON_SPEED * dt);
            if self.draw_stars {
                for star in &mut self.stars {
                    star.x = wrap_x(star.x, STAR_SPEED * dt);
                }
            }
        } else {
            self.place_stars(rng);
        }
        self.draw_stars = true;
    }

    pub fn place_stars(&mut self, rng: &mut GameRng) {
        self.stars.clear();
        let seg = WORLD_WIDTH * 0.5;
        for i in 0..2 {
            let x = rng.range_f64(seg * (i as f64), seg * ((i + 1) as f64));
            let y = rng.range_f64(0.0, STAR_MAX_Y);
            self.stars.push(Star { x, y, index: i });
        }
    }

    pub fn reset(&mut self, rng: &mut GameRng) {
        self.current_phase = 0;
        self.opacity = 0.0;
        self.draw_stars = false;
        self.place_stars(rng);
    }
}

fn wrap_x(x: f64, delta: f64) -> f64 {
    if x < -MOON_WIDTH { WORLD_WIDTH } else { x - delta }
}
