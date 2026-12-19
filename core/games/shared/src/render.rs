use crate::units::ScreenRect;

/// Logical sprite sheet variant (1x LDPI vs 2x HDPI).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SpriteScale {
    Ldpi,
    Hdpi,
}

/// Source rectangle inside a sprite sheet image (in image pixels).
#[derive(Debug, Clone, Copy)]
pub struct SpriteSource {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// Generalized 2D render command produced in screen coordinates by a game.
#[derive(Debug, Clone)]
pub enum RenderCommand {
    Clear {
        width: f64,
        height: f64,
    },
    FillRect {
        rect: ScreenRect,
        color: &'static str,
    },
    StrokeRect {
        rect: ScreenRect,
        color: &'static str,
        line_width: f64,
    },
    DrawSprite {
        sheet: &'static str,
        src: SpriteSource,
        dst: ScreenRect,
        alpha: f64,
    },
    SetInverted(bool),
}

/// Target surface consuming generalized render commands (e.g. WASM Canvas2D).
pub trait RenderTarget {
    /// Returns true if the current display/target prefers 2x HDPI sprite assets.
    fn is_hdpi(&self) -> bool;

    /// Executes a batch of screen-space render commands.
    fn execute(&mut self, commands: &[RenderCommand]);
}
