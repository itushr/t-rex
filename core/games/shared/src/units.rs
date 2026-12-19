use serde::{Deserialize, Serialize};

/// Standard spatial unit (meters) used by all game simulations.
pub type Meters = f64;
/// Standard time unit (seconds) used by all game simulations.
pub type Seconds = f64;

/// Logical game world dimensions in standard units (meters).
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct WorldSize {
    pub width: Meters,
    pub height: Meters,
}

/// Rectangle in standard world units (meters).
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct WorldRect {
    pub x: Meters,
    pub y: Meters,
    pub width: Meters,
    pub height: Meters,
}

/// Rectangle in device-independent screen pixels.
#[derive(Debug, Clone, Copy)]
pub struct ScreenRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// Converts standard world units (meters) to screen pixels for rendering.
#[derive(Debug, Clone, Copy)]
pub struct Viewport {
    pub world: WorldSize,
    pub screen_width: f64,
    pub screen_height: f64,
    pub dpr: f64,
    pub scale: f64,
    pub offset_x: f64,
    pub offset_y: f64,
}

impl Viewport {
    /// Creates a letterboxed viewport preserving the world's aspect ratio.
    pub fn new(world: WorldSize, screen_width: f64, screen_height: f64, dpr: f64) -> Self {
        let sw = screen_width.max(1.0);
        let sh = screen_height.max(1.0);
        let sx = sw / world.width.max(0.001);
        let sy = sh / world.height.max(0.001);
        let scale = sx.min(sy);
        let offset_x = (sw - world.width * scale) * 0.5;
        let offset_y = (sh - world.height * scale) * 0.5;
        Self {
            world,
            screen_width: sw,
            screen_height: sh,
            dpr: dpr.max(1.0),
            scale,
            offset_x,
            offset_y,
        }
    }

    /// Converts a world X coordinate (meters) to screen X (pixels).
    pub fn to_screen_x(&self, x: Meters) -> f64 {
        self.offset_x + x * self.scale
    }

    /// Converts a world Y coordinate (meters) to screen Y (pixels).
    pub fn to_screen_y(&self, y: Meters) -> f64 {
        self.offset_y + y * self.scale
    }

    /// Converts a world length (meters) to screen pixels.
    pub fn to_screen_len(&self, len: Meters) -> f64 {
        len * self.scale
    }

    /// Converts a world rectangle to screen pixel coordinates.
    pub fn to_screen_rect(&self, r: WorldRect) -> ScreenRect {
        ScreenRect {
            x: self.to_screen_x(r.x),
            y: self.to_screen_y(r.y),
            width: self.to_screen_len(r.width),
            height: self.to_screen_len(r.height),
        }
    }
}
