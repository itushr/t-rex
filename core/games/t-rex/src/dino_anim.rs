use crate::constants::*;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DinoAnimStatus {
    Waiting,
    Running,
    Jumping,
    Ducking,
    Crashed,
}

impl DinoAnimStatus {
    pub fn frames(self) -> &'static [f64] {
        match self {
            Self::Waiting => &[44.0, 0.0],
            Self::Running => &[88.0, 132.0],
            Self::Jumping => &[0.0],
            Self::Ducking => &[264.0, 323.0],
            Self::Crashed => &[220.0],
        }
    }

    pub fn frame_period(self) -> f64 {
        match self {
            Self::Waiting => 1.0 / 3.0,
            Self::Running => 1.0 / 12.0,
            Self::Jumping | Self::Crashed => 1.0 / 60.0,
            Self::Ducking => 1.0 / 8.0,
        }
    }

    pub fn sprite_x(self, frame_idx: usize) -> f64 {
        let frames = self.frames();
        frames[frame_idx % frames.len()]
    }
}

pub fn intro_step_x(x: f64, dt: f64) -> f64 {
    (x + (DINO_START_X / DINO_INTRO_DURATION) * dt).min(DINO_START_X)
}
