use crate::constants::*;
use crate::score::DistanceMeter;
use game_shared::{RenderCommand, SpriteSource, Viewport, WorldRect};

const DIGIT_W: f64 = 10.0 * METERS_PER_PX;
const DIGIT_H: f64 = 13.0 * METERS_PER_PX;
const DIGIT_STEP: f64 = 11.0 * METERS_PER_PX;
const METER_Y: f64 = 5.0 * METERS_PER_PX;
const MAX_UNITS: usize = 5;

pub fn sprite_cmd(
    sheet: &'static str, sx: f64, sy: f64, sw: f64, sh: f64,
    dst: WorldRect, vp: &Viewport, hdpi: bool, alpha: f64,
) -> RenderCommand {
    let k = if hdpi { 2.0 } else { 1.0 };
    RenderCommand::DrawSprite {
        sheet,
        src: SpriteSource { x: sx, y: sy, width: sw * k, height: sh * k },
        dst: vp.to_screen_rect(dst),
        alpha,
    }
}

fn push_glyphs(
    cmds: &mut Vec<RenderCommand>, glyphs: &[Option<u32>], base_x: f64,
    def: &SpriteDef, vp: &Viewport, hdpi: bool, sheet: &'static str, alpha: f64,
) {
    let k = if hdpi { 2.0 } else { 1.0 };
    for (i, g) in glyphs.iter().enumerate() {
        let Some(idx) = g else { continue };
        let sx = def.text_sprite.x + 10.0 * (*idx as f64) * k;
        let dst = WorldRect { x: base_x + (i as f64) * DIGIT_STEP, y: METER_Y, width: DIGIT_W, height: DIGIT_H };
        cmds.push(sprite_cmd(sheet, sx, def.text_sprite.y, 10.0, 13.0, dst, vp, hdpi, alpha));
    }
}

pub fn push_score_hud(
    cmds: &mut Vec<RenderCommand>, meter: &DistanceMeter,
    def: &SpriteDef, vp: &Viewport, hdpi: bool, sheet: &'static str,
) {
    let base_x = WORLD_WIDTH - DIGIT_STEP * ((MAX_UNITS + 1) as f64);
    if meter.paint_digits {
        let s = format!("{:0>5}", meter.current_score);
        let glyphs: Vec<Option<u32>> = s.chars().rev().take(MAX_UNITS).collect::<Vec<_>>()
            .into_iter().rev().map(|c| Some(c.to_digit(10).unwrap_or(0))).collect();
        push_glyphs(cmds, &glyphs, base_x, def, vp, hdpi, sheet, 1.0);
    }
    if meter.high_score > 0 {
        let hi_x = base_x - (MAX_UNITS as f64) * 2.0 * DIGIT_W;
        let s = format!("{:0>5}", meter.high_score);
        let mut glyphs = vec![Some(10), Some(11), None];
        glyphs.extend(s.chars().rev().take(MAX_UNITS).collect::<Vec<_>>()
            .into_iter().rev().map(|c| Some(c.to_digit(10).unwrap_or(0))));
        push_glyphs(cmds, &glyphs, hi_x, def, vp, hdpi, sheet, 0.8);
    }
}

pub fn push_game_over_panel(
    cmds: &mut Vec<RenderCommand>, def: &SpriteDef, vp: &Viewport, hdpi: bool, sheet: &'static str,
) {
    let k = if hdpi { 2.0 } else { 1.0 };
    let cx = WORLD_WIDTH * 0.5;
    let tw = 191.0 * METERS_PER_PX;
    let th = 11.0 * METERS_PER_PX;
    let text_dst = WorldRect {
        x: cx - tw * 0.5, y: (WORLD_HEIGHT - 25.0 * METERS_PER_PX) / 3.0, width: tw, height: th,
    };
    cmds.push(sprite_cmd(sheet, def.text_sprite.x, def.text_sprite.y + 13.0 * k, 191.0, 11.0, text_dst, vp, hdpi, 1.0));
    let rw = 36.0 * METERS_PER_PX;
    let rh = 32.0 * METERS_PER_PX;
    let btn_dst = WorldRect { x: cx - rw * 0.5, y: WORLD_HEIGHT * 0.5, width: rw, height: rh };
    cmds.push(sprite_cmd(sheet, def.restart.x, def.restart.y, 36.0, 32.0, btn_dst, vp, hdpi, 1.0));
}
