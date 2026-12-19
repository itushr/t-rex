use crate::collision::CollisionBox;
use crate::constants::METERS_PER_PX;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ObstacleKind {
    CactusSmall,
    CactusLarge,
    Pterodactyl,
}

impl ObstacleKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::CactusSmall => "CACTUS_SMALL",
            Self::CactusLarge => "CACTUS_LARGE",
            Self::Pterodactyl => "PTERODACTYL",
        }
    }

    pub fn type_id(self) -> f32 {
        match self {
            Self::CactusSmall => 1.0,
            Self::CactusLarge => 2.0,
            Self::Pterodactyl => 3.0,
        }
    }

    pub fn is_bird(self) -> bool { matches!(self, Self::Pterodactyl) }
}

pub struct ObstacleSpec {
    pub kind: ObstacleKind,
    pub width: f64,
    pub height: f64,
    pub y_choices: &'static [f64],
    pub multiple_speed: f64,
    pub min_gap: f64,
    pub min_speed: f64,
    pub speed_offset: f64,
    pub num_frames: usize,
    pub frame_period: f64,
    pub boxes: &'static [CollisionBox],
}

const SMALL_BOXES: [CollisionBox; 3] = [
    CollisionBox::from_px(0.0, 7.0, 5.0, 27.0),
    CollisionBox::from_px(4.0, 0.0, 6.0, 34.0),
    CollisionBox::from_px(10.0, 4.0, 7.0, 14.0),
];
const LARGE_BOXES: [CollisionBox; 3] = [
    CollisionBox::from_px(0.0, 12.0, 7.0, 38.0),
    CollisionBox::from_px(8.0, 0.0, 7.0, 49.0),
    CollisionBox::from_px(13.0, 10.0, 10.0, 38.0),
];
const BIRD_BOXES: [CollisionBox; 5] = [
    CollisionBox::from_px(15.0, 15.0, 16.0, 5.0),
    CollisionBox::from_px(18.0, 21.0, 24.0, 6.0),
    CollisionBox::from_px(2.0, 14.0, 4.0, 3.0),
    CollisionBox::from_px(6.0, 10.0, 4.0, 7.0),
    CollisionBox::from_px(10.0, 8.0, 6.0, 9.0),
];

pub const CACTUS_SMALL_SPEC: ObstacleSpec = ObstacleSpec {
    kind: ObstacleKind::CactusSmall, width: 17.0 * METERS_PER_PX, height: 35.0 * METERS_PER_PX,
    y_choices: &[105.0 * METERS_PER_PX], multiple_speed: 4.0 * 1.2, min_gap: 120.0 * METERS_PER_PX,
    min_speed: 0.0, speed_offset: 0.0, num_frames: 1, frame_period: 1.0, boxes: &SMALL_BOXES,
};
pub const CACTUS_LARGE_SPEC: ObstacleSpec = ObstacleSpec {
    kind: ObstacleKind::CactusLarge, width: 25.0 * METERS_PER_PX, height: 50.0 * METERS_PER_PX,
    y_choices: &[90.0 * METERS_PER_PX], multiple_speed: 7.0 * 1.2, min_gap: 120.0 * METERS_PER_PX,
    min_speed: 0.0, speed_offset: 0.0, num_frames: 1, frame_period: 1.0, boxes: &LARGE_BOXES,
};
pub const PTERODACTYL_SPEC: ObstacleSpec = ObstacleSpec {
    kind: ObstacleKind::Pterodactyl, width: 46.0 * METERS_PER_PX, height: 40.0 * METERS_PER_PX,
    y_choices: &[100.0 * METERS_PER_PX, 75.0 * METERS_PER_PX, 50.0 * METERS_PER_PX],
    multiple_speed: 999.0 * 1.2, min_gap: 150.0 * METERS_PER_PX, min_speed: 8.5 * 1.2,
    speed_offset: 0.8 * 1.2, num_frames: 2, frame_period: 1.0 / 6.0, boxes: &BIRD_BOXES,
};
pub const ALL_SPECS: [&ObstacleSpec; 3] = [&CACTUS_SMALL_SPEC, &CACTUS_LARGE_SPEC, &PTERODACTYL_SPEC];
