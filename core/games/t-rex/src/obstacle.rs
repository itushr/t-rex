use crate::collision::CollisionBox;
use crate::constants::*;
use crate::obstacle_types::{ObstacleKind, ObstacleSpec};
use game_shared::GameRng;

const MAX_GAP_COEFFICIENT: f64 = 1.5;
const MAX_OBSTACLE_LENGTH: i32 = 3;

/// Active obstacle instance in standard world units (meters, m/s).
#[derive(Debug, Clone)]
pub struct Obstacle {
    pub kind: ObstacleKind,
    pub unit_width: f64,
    pub height: f64,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub size: u32,
    pub gap: f64,
    pub speed_offset: f64,
    pub current_frame: usize,
    pub num_frames: usize,
    pub frame_period: f64,
    pub anim_timer: f64,
    pub collision_boxes: Vec<CollisionBox>,
    pub following_created: bool,
    pub cleared: bool,
    pub remove: bool,
}

impl Obstacle {
    pub fn spawn(spec: &ObstacleSpec, speed_mps: f64, rng: &mut GameRng) -> Self {
        let mut size = rng.range_i32(1, MAX_OBSTACLE_LENGTH) as u32;
        if size > 1 && spec.multiple_speed > speed_mps {
            size = 1;
        }
        let width = spec.width * (size as f64);
        let y_idx = rng.range_i32(0, (spec.y_choices.len() as i32) - 1) as usize;
        let y = spec.y_choices[y_idx];
        let mut boxes = spec.boxes.to_vec();
        if size > 1 && boxes.len() >= 3 {
            boxes[1].width = width - boxes[0].width - boxes[2].width;
            boxes[2].x = width - boxes[2].width;
        }
        let speed_offset = if spec.speed_offset > 0.0 {
            if rng.next_f64() > 0.5 { spec.speed_offset } else { -spec.speed_offset }
        } else {
            0.0
        };
        let min_gap = width * speed_mps * (PX_PER_METER / REF_FPS) + spec.min_gap * GAP_COEFFICIENT;
        let max_gap = min_gap * MAX_GAP_COEFFICIENT;
        let gap = rng.range_f64(min_gap, max_gap);
        Self {
            kind: spec.kind,
            unit_width: spec.width,
            height: spec.height,
            x: WORLD_WIDTH + spec.width,
            y,
            width,
            size,
            gap,
            speed_offset,
            current_frame: 0,
            num_frames: spec.num_frames,
            frame_period: spec.frame_period,
            anim_timer: 0.0,
            collision_boxes: boxes,
            following_created: false,
            cleared: false,
            remove: false,
        }
    }

    pub fn update(&mut self, dt: f64, speed_mps: f64) {
        if self.remove { return; }
        let eff_speed = speed_mps + self.speed_offset;
        self.x -= eff_speed * dt;
        if self.num_frames > 1 {
            self.anim_timer += dt;
            if self.anim_timer >= self.frame_period {
                self.current_frame = (self.current_frame + 1) % self.num_frames;
                self.anim_timer = 0.0;
            }
        }
        if self.x + self.width <= 0.0 {
            self.remove = true;
        }
    }

    pub fn is_visible(&self) -> bool {
        self.x + self.width > 0.0
    }

    pub fn outer_box(&self) -> CollisionBox {
        CollisionBox { x: self.x, y: self.y, width: self.width, height: self.height }
    }
}
