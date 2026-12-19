use crate::constants::SCORE_COEFFICIENT;

const ACHIEVEMENT_STEP: u32 = 100;
const FLASH_DURATION: f64 = 0.25;
const FLASH_ITERATIONS: u32 = 3;

/// Tracks distance score, high score, and 100-point milestone flashing.
pub struct DistanceMeter {
    pub high_score: u32,
    pub current_score: u32,
    pub last_achievement: u32,
    pub achievement_active: bool,
    pub flash_timer: f64,
    pub flash_iterations: u32,
    pub paint_digits: bool,
}

impl DistanceMeter {
    pub fn new() -> Self {
        Self {
            high_score: 0,
            current_score: 0,
            last_achievement: 0,
            achievement_active: false,
            flash_timer: 0.0,
            flash_iterations: 0,
            paint_digits: true,
        }
    }

    pub fn actual_score(distance_m: f64) -> u32 {
        if distance_m <= 0.0 { 0 } else { (distance_m * SCORE_COEFFICIENT).round() as u32 }
    }

    /// Updates score state and returns `Some(milestone)` when crossing a 100-pt milestone.
    pub fn update(&mut self, dt: f64, distance_m: f64) -> Option<u32> {
        let score = Self::actual_score(distance_m);
        self.current_score = score;
        let mut milestone = None;

        if !self.achievement_active {
            self.paint_digits = true;
            if score > 0 && score % ACHIEVEMENT_STEP == 0 && self.last_achievement != score {
                self.last_achievement = score;
                self.achievement_active = true;
                self.flash_timer = 0.0;
                self.flash_iterations = 0;
                milestone = Some(score);
            }
        } else if self.flash_iterations <= FLASH_ITERATIONS {
            self.flash_timer += dt;
            self.paint_digits = self.flash_timer >= FLASH_DURATION;
            if self.flash_timer > FLASH_DURATION * 2.0 {
                self.flash_timer = 0.0;
                self.flash_iterations += 1;
            }
        } else {
            self.achievement_active = false;
            self.flash_iterations = 0;
            self.flash_timer = 0.0;
            self.paint_digits = true;
        }
        milestone
    }

    pub fn commit_high_score(&mut self, distance_m: f64) {
        let score = Self::actual_score(distance_m);
        if score > self.high_score {
            self.high_score = score;
        }
        self.achievement_active = false;
    }

    pub fn reset(&mut self) {
        self.current_score = 0;
        self.last_achievement = 0;
        self.achievement_active = false;
        self.flash_timer = 0.0;
        self.flash_iterations = 0;
        self.paint_digits = true;
    }
}
