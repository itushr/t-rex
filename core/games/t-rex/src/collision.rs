use crate::constants::METERS_PER_PX;
use game_shared::WorldRect;

/// Axis-aligned bounding box in standard meters.
#[derive(Debug, Clone, Copy)]
pub struct CollisionBox {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl CollisionBox {
    /// Creates a box from reference pixel coordinates converted to standard meters.
    pub const fn from_px(x: f64, y: f64, w: f64, h: f64) -> Self {
        Self {
            x: x * METERS_PER_PX,
            y: y * METERS_PER_PX,
            width: w * METERS_PER_PX,
            height: h * METERS_PER_PX,
        }
    }

    pub fn offset(self, adj: Self) -> Self {
        Self {
            x: self.x + adj.x,
            y: self.y + adj.y,
            width: self.width,
            height: self.height,
        }
    }

    pub fn intersects(self, other: Self) -> bool {
        self.x < other.x + other.width
            && self.x + self.width > other.x
            && self.y < other.y + other.height
            && self.y + self.height > other.y
    }

    pub fn as_world_rect(self) -> WorldRect {
        WorldRect {
            x: self.x,
            y: self.y,
            width: self.width,
            height: self.height,
        }
    }
}

pub const TREX_BOXES_DUCKING: [CollisionBox; 1] = [CollisionBox::from_px(1.0, 18.0, 55.0, 25.0)];

pub const TREX_BOXES_RUNNING: [CollisionBox; 6] = [
    CollisionBox::from_px(22.0, 0.0, 17.0, 16.0),
    CollisionBox::from_px(1.0, 18.0, 30.0, 9.0),
    CollisionBox::from_px(10.0, 35.0, 14.0, 8.0),
    CollisionBox::from_px(1.0, 24.0, 29.0, 5.0),
    CollisionBox::from_px(5.0, 30.0, 21.0, 4.0),
    CollisionBox::from_px(9.0, 34.0, 15.0, 4.0),
];

/// Detailed multi-box collision test matching `runner.js` `checkForCollision`.
pub fn check_collision(
    dino_box: CollisionBox,
    dino_ducking: bool,
    obs_box: CollisionBox,
    obs_boxes: &[CollisionBox],
) -> bool {
    let pad = 1.0 * METERS_PER_PX;
    let outer_dino = CollisionBox {
        x: dino_box.x + pad,
        y: dino_box.y + pad,
        width: dino_box.width - 2.0 * pad,
        height: dino_box.height - 2.0 * pad,
    };
    let outer_obs = CollisionBox {
        x: obs_box.x + pad,
        y: obs_box.y + pad,
        width: obs_box.width - 2.0 * pad,
        height: obs_box.height - 2.0 * pad,
    };
    if !outer_dino.intersects(outer_obs) {
        return false;
    }
    let dino_sub: &[CollisionBox] = if dino_ducking {
        &TREX_BOXES_DUCKING
    } else {
        &TREX_BOXES_RUNNING
    };
    for db in dino_sub {
        let adj_d = db.offset(outer_dino);
        for ob in obs_boxes {
            if adj_d.intersects(ob.offset(outer_obs)) {
                return true;
            }
        }
    }
    false
}
