use crate::render::{RenderCommand, RenderTarget};
use crate::units::{Viewport, WorldSize};
use crate::wasm::draw::draw_command;
use crate::wasm::sprites::SpriteRegistry;
use wasm_bindgen::JsCast;
use web_sys::{CanvasRenderingContext2d, HtmlCanvasElement};

/// Canvas2D renderer executing generalized `RenderCommand` batches inside WASM.
#[derive(Default)]
pub struct Canvas2dRenderer {
    canvas: Option<HtmlCanvasElement>,
    ctx: Option<CanvasRenderingContext2d>,
    pub sprites: SpriteRegistry,
    screen_width: f64,
    screen_height: f64,
    dpr: f64,
    inverted: bool,
}

impl Canvas2dRenderer {
    /// Attaches a DOM `<canvas>` and configures backing buffer dimensions for `dpr`.
    pub fn attach(&mut self, canvas: HtmlCanvasElement, w: f64, h: f64) -> Result<(), String> {
        let ctx_obj = canvas
            .get_context("2d")
            .map_err(|e| format!("{e:?}"))?
            .ok_or_else(|| "Canvas 2D context unavailable".to_string())?;
        let ctx: CanvasRenderingContext2d =
            ctx_obj.dyn_into().map_err(|_| "Failed to cast 2D context")?;
        self.canvas = Some(canvas);
        self.ctx = Some(ctx);
        self.resize(w, h);
        Ok(())
    }

    /// Updates CSS and backing pixel dimensions for responsive screen sizing.
    pub fn resize(&mut self, width: f64, height: f64) {
        let dpr = web_sys::window().map(|w| w.device_pixel_ratio().max(1.0)).unwrap_or(1.0);
        self.dpr = dpr;
        self.screen_width = width.max(1.0);
        self.screen_height = height.max(1.0);
        if let (Some(canvas), Some(ctx)) = (&self.canvas, &self.ctx) {
            canvas.set_width((self.screen_width * dpr).round() as u32);
            canvas.set_height((self.screen_height * dpr).round() as u32);
            let _ = ctx.set_transform(dpr, 0.0, 0.0, dpr, 0.0, 0.0);
        }
    }

    pub fn is_attached(&self) -> bool {
        self.ctx.is_some()
    }

    pub fn viewport(&self, world: WorldSize) -> Viewport {
        Viewport::new(world, self.screen_width, self.screen_height, self.dpr)
    }

    fn apply_inverted(&mut self, inv: bool) {
        if self.inverted == inv { return; }
        self.inverted = inv;
        if let Some(body) = web_sys::window().and_then(|w| w.document()).and_then(|d| d.body()) {
            let list = body.class_list();
            let _ = if inv { list.add_1("inverted") } else { list.remove_1("inverted") };
        }
    }
}

impl RenderTarget for Canvas2dRenderer {
    fn is_hdpi(&self) -> bool { self.dpr > 1.0 }

    fn execute(&mut self, commands: &[RenderCommand]) {
        for cmd in commands {
            if let RenderCommand::SetInverted(inv) = cmd {
                self.apply_inverted(*inv);
            } else if let Some(ctx) = &self.ctx {
                draw_command(ctx, &self.sprites, cmd);
            }
        }
    }
}
