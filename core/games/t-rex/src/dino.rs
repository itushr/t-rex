use crate::collision::CollisionBox;
use crate::constants::*;
pub use crate::dino_anim::DinoAnimStatus;
use crate::dino_anim::intro_step_x;

/// T-Rex character physics and animation state in standard units (meters, seconds).
pub struct Dino {
    pub x: f64,
    pub y: f64,
    pub ground_y: f64,
    pub jump_velocity: f64,
    pub jumping: bool,
    pub ducking: bool,
    pub speed_drop: bool,
    pub reached_min_height: bool,
    pub jump_count: u32,
    pub playing_intro: bool,
    pub status: DinoAnimStatus,
    pub current_frame: usize,
    pub anim_timer: f64,
}

impl Dino {
    pub fn new() -> Self {
        Self {
            x: DINO_START_X, y: DINO_GROUND_Y, ground_y: DINO_GROUND_Y, jump_velocity: 0.0,
            jumping: false, ducking: false, speed_drop: false, reached_min_height: false,
            jump_count: 0, playing_intro: false, status: DinoAnimStatus::Waiting,
            current_frame: 0, anim_timer: 0.0,
        }
    }

    pub fn set_status(&mut self, status: DinoAnimStatus) {
        self.status = status;
        self.current_frame = 0;
        self.anim_timer = 0.0;
    }

    pub fn start_jump(&mut self, speed_mps: f64) -> bool {
        if self.jumping { return false; }
        self.set_status(DinoAnimStatus::Jumping);
        self.jump_velocity = DINO_INITIAL_JUMP_VEL - (speed_mps / 10.0);
        self.jumping = true;
        self.reached_min_height = false;
        self.speed_drop = false;
        true
    }

    pub fn end_jump(&mut self) {
        if self.reached_min_height && self.jump_velocity < DINO_DROP_VEL { self.jump_velocity = DINO_DROP_VEL; }
    }

    pub fn set_speed_drop(&mut self) {
        self.speed_drop = true;
        self.jump_velocity = 1.0 * REF_FPS * METERS_PER_PX;
    }

    pub fn set_duck(&mut self, active: bool) {
        if active && self.status != DinoAnimStatus::Ducking {
            self.set_status(DinoAnimStatus::Ducking); self.ducking = true;
        } else if !active && self.status == DinoAnimStatus::Ducking {
            self.set_status(DinoAnimStatus::Running); self.ducking = false;
        }
    }

    pub fn reset(&mut self) {
        self.y = self.ground_y; self.jump_velocity = 0.0; self.jumping = false;
        self.ducking = false; self.speed_drop = false; self.jump_count = 0;
        self.set_status(DinoAnimStatus::Running);
    }

    pub fn update_jump(&mut self, dt: f64) {
        let coeff = if self.speed_drop { DINO_SPEED_DROP_COEFF } else { 1.0 };
        self.y += self.jump_velocity * coeff * dt;
        self.jump_velocity += DINO_GRAVITY * dt;
        if self.y < self.ground_y - DINO_MIN_JUMP_HEIGHT || self.speed_drop { self.reached_min_height = true; }
        if self.y < DINO_MAX_JUMP_HEIGHT || self.speed_drop { self.end_jump(); }
        if self.y > self.ground_y { self.reset(); self.jump_count += 1; }
        self.update_anim(dt);
    }

    pub fn update_anim(&mut self, dt: f64) {
        self.anim_timer += dt;
        if self.playing_intro && self.x < DINO_START_X { self.x = intro_step_x(self.x, dt); }
        if self.anim_timer >= self.status.frame_period() {
            self.current_frame = (self.current_frame + 1) % self.status.frames().len();
            self.anim_timer = 0.0;
        }
        if self.speed_drop && self.y >= self.ground_y { self.speed_drop = false; self.set_duck(true); }
    }

    pub fn outer_box(&self) -> CollisionBox {
        CollisionBox { x: self.x, y: self.y, width: DINO_WIDTH, height: DINO_HEIGHT }
    }
}
