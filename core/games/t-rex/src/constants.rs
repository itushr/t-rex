use game_shared::{Meters, Seconds};

/// Conversion factor between standard meters and Chrome Dino reference pixels (600x150).
pub const PX_PER_METER: f64 = 50.0;
pub const METERS_PER_PX: f64 = 1.0 / PX_PER_METER;
pub const REF_FPS: f64 = 60.0;

pub const WORLD_WIDTH: Meters = 600.0 * METERS_PER_PX; // 12.0 m
pub const WORLD_HEIGHT: Meters = 150.0 * METERS_PER_PX; // 3.0 m
pub const BOTTOM_PAD: Meters = 10.0 * METERS_PER_PX; // 0.2 m

pub const DEFAULT_SPEED: f64 = 6.0 * REF_FPS * METERS_PER_PX; // 7.2 m/s
pub const MAX_SPEED: f64 = 13.0 * REF_FPS * METERS_PER_PX; // 15.6 m/s
pub const ACCELERATION: f64 = 0.001 * REF_FPS * REF_FPS * METERS_PER_PX; // 0.072 m/s^2

pub const CLEAR_TIME: Seconds = 3.0;
pub const GAP_COEFFICIENT: f64 = 0.6;
pub const INVERT_FADE_DURATION: Seconds = 12.0;
pub const INVERT_DISTANCE: u32 = 700;
pub const MAX_OBSTACLE_DUPLICATION: usize = 2;
pub const SCORE_COEFFICIENT: f64 = 0.025 * PX_PER_METER; // 1.25 pts/m

pub const DINO_WIDTH: Meters = 44.0 * METERS_PER_PX; // 0.88 m
pub const DINO_HEIGHT: Meters = 47.0 * METERS_PER_PX; // 0.94 m
pub const DINO_WIDTH_DUCK: Meters = 59.0 * METERS_PER_PX; // 1.18 m
pub const DINO_HEIGHT_DUCK: Meters = 25.0 * METERS_PER_PX; // 0.50 m
pub const DINO_START_X: Meters = 50.0 * METERS_PER_PX; // 1.0 m
pub const DINO_GROUND_Y: Meters = WORLD_HEIGHT - DINO_HEIGHT - BOTTOM_PAD; // 1.86 m

pub const DINO_GRAVITY: f64 = 0.6 * REF_FPS * REF_FPS * METERS_PER_PX; // 43.2 m/s^2
pub const DINO_INITIAL_JUMP_VEL: f64 = -10.0 * REF_FPS * METERS_PER_PX; // -12.0 m/s
pub const DINO_DROP_VEL: f64 = -5.0 * REF_FPS * METERS_PER_PX; // -6.0 m/s
pub const DINO_SPEED_DROP_COEFF: f64 = 3.0;
pub const DINO_MIN_JUMP_HEIGHT: Meters = 30.0 * METERS_PER_PX; // 0.6 m
pub const DINO_MAX_JUMP_HEIGHT: Meters = 30.0 * METERS_PER_PX; // 0.6 m
pub const DINO_INTRO_DURATION: Seconds = 1.5;

#[derive(Debug, Clone, Copy)]
pub struct SpritePos {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Copy)]
pub struct SpriteDef {
    pub cactus_large: SpritePos,
    pub cactus_small: SpritePos,
    pub cloud: SpritePos,
    pub horizon: SpritePos,
    pub moon: SpritePos,
    pub pterodactyl: SpritePos,
    pub restart: SpritePos,
    pub text_sprite: SpritePos,
    pub trex: SpritePos,
    pub star: SpritePos,
}

pub const SPRITE_LDPI: SpriteDef = SpriteDef {
    cactus_large: SpritePos { x: 332.0, y: 2.0 },
    cactus_small: SpritePos { x: 228.0, y: 2.0 },
    cloud: SpritePos { x: 86.0, y: 2.0 },
    horizon: SpritePos { x: 2.0, y: 54.0 },
    moon: SpritePos { x: 484.0, y: 2.0 },
    pterodactyl: SpritePos { x: 134.0, y: 2.0 },
    restart: SpritePos { x: 2.0, y: 2.0 },
    text_sprite: SpritePos { x: 655.0, y: 2.0 },
    trex: SpritePos { x: 848.0, y: 2.0 },
    star: SpritePos { x: 645.0, y: 2.0 },
};

pub const SPRITE_HDPI: SpriteDef = SpriteDef {
    cactus_large: SpritePos { x: 652.0, y: 2.0 },
    cactus_small: SpritePos { x: 446.0, y: 2.0 },
    cloud: SpritePos { x: 166.0, y: 2.0 },
    horizon: SpritePos { x: 2.0, y: 104.0 },
    moon: SpritePos { x: 954.0, y: 2.0 },
    pterodactyl: SpritePos { x: 260.0, y: 2.0 },
    restart: SpritePos { x: 2.0, y: 2.0 },
    text_sprite: SpritePos { x: 1294.0, y: 2.0 },
    trex: SpritePos { x: 1678.0, y: 2.0 },
    star: SpritePos { x: 1276.0, y: 2.0 },
};
