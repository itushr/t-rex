use crate::render::RenderCommand;
use crate::wasm::sprites::SpriteRegistry;
use web_sys::CanvasRenderingContext2d;

/// Executes one screen-space `RenderCommand` onto a Canvas 2D context.
pub fn draw_command(ctx: &CanvasRenderingContext2d, sprites: &SpriteRegistry, cmd: &RenderCommand) {
    match cmd {
        RenderCommand::Clear { width, height } => ctx.clear_rect(0.0, 0.0, *width, *height),
        RenderCommand::FillRect { rect, color } => {
            ctx.set_fill_style_str(color);
            ctx.fill_rect(rect.x, rect.y, rect.width, rect.height);
        }
        RenderCommand::StrokeRect { rect, color, line_width } => {
            ctx.set_stroke_style_str(color);
            ctx.set_line_width(*line_width);
            ctx.stroke_rect(rect.x, rect.y, rect.width, rect.height);
        }
        RenderCommand::DrawSprite { sheet, src, dst, alpha } => {
            if let Some(img) = sprites.get_ready(sheet) {
                ctx.save();
                ctx.set_global_alpha(*alpha);
                let _ = ctx.draw_image_with_html_image_element_and_sw_and_sh_and_dx_and_dy_and_dw_and_dh(
                    img, src.x, src.y, src.width, src.height, dst.x, dst.y, dst.width, dst.height,
                );
                ctx.restore();
            }
        }
        RenderCommand::SetInverted(_) => {}
    }
}
