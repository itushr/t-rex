use crate::constants::*;
use crate::dino::{Dino, DinoAnimStatus};
use crate::horizon::{CLOUD_HEIGHT, CLOUD_WIDTH, HORIZON_HEIGHT, HORIZON_Y, HorizonVisuals};
use crate::night_mode::{MOON_HEIGHT, MOON_PHASES, MOON_WIDTH, STAR_SIZE};
use crate::obstacle::Obstacle;
use crate::obstacle_types::ObstacleKind;
use crate::render_hud::{push_game_over_panel, push_score_hud, sprite_cmd};
use crate::score::DistanceMeter;
use game_shared::{RenderCommand, Viewport, WorldRect};

/// Converts T-Rex world state (meters) into screen-space `RenderCommand`s.
pub fn build_trex_render(
    dino: &Dino,
    obstacles: &[Obstacle],
    horizon: &HorizonVisuals,
    meter: &DistanceMeter,
    crashed: bool,
    inverted: bool,
    vp: &Viewport,
    hdpi: bool,
) -> Vec<RenderCommand> {
    let sheet = if hdpi { "hdpi" } else { "ldpi" };
    let def = if hdpi { &SPRITE_HDPI } else { &SPRITE_LDPI };
    let k = if hdpi { 2.0 } else { 1.0 };
    let mut cmds = Vec::with_capacity(32);

    cmds.push(RenderCommand::SetInverted(inverted));
    cmds.push(RenderCommand::Clear { width: vp.screen_width, height: vp.screen_height });

    for i in 0..2 {
        let sx = def.horizon.x + horizon.line_src_offset[i] * k;
        let dst = WorldRect { x: horizon.line_x[i], y: HORIZON_Y, width: WORLD_WIDTH, height: HORIZON_HEIGHT };
        cmds.push(sprite_cmd(sheet, sx, def.horizon.y, 600.0, 12.0, dst, vp, hdpi, 1.0));
    }

    if horizon.night.opacity > 0.0 {
        let nm = &horizon.night;
        if nm.draw_stars {
            for s in &nm.stars {
                let sy = def.star.y + 9.0 * (s.index as f64) * k;
                let dst = WorldRect { x: s.x, y: s.y, width: STAR_SIZE, height: STAR_SIZE };
                cmds.push(sprite_cmd(sheet, def.star.x, sy, 9.0, 9.0, dst, vp, hdpi, nm.opacity));
            }
        }
        let moon_w_px = if nm.current_phase == 3 { 40.0 } else { 20.0 };
        let moon_sx = def.moon.x + MOON_PHASES[nm.current_phase] * k;
        let moon_dst = WorldRect { x: nm.x, y: nm.y, width: MOON_WIDTH * (moon_w_px / 20.0), height: MOON_HEIGHT };
        cmds.push(sprite_cmd(sheet, moon_sx, def.moon.y, moon_w_px, 40.0, moon_dst, vp, hdpi, nm.opacity));
    }

    for c in &horizon.clouds {
        let dst = WorldRect { x: c.x, y: c.y, width: CLOUD_WIDTH, height: CLOUD_HEIGHT };
        cmds.push(sprite_cmd(sheet, def.cloud.x, def.cloud.y, 46.0, 14.0, dst, vp, hdpi, 1.0));
    }

    for ob in obstacles {
        let sp = match ob.kind {
            ObstacleKind::CactusSmall => def.cactus_small,
            ObstacleKind::CactusLarge => def.cactus_large,
            ObstacleKind::Pterodactyl => def.pterodactyl,
        };
        let unit_w_px = ob.unit_width * PX_PER_METER;
        let h_px = ob.height * PX_PER_METER;
        let size = ob.size as f64;
        let mut sx = sp.x + (unit_w_px * k * size) * (0.5 * (size - 1.0));
        if ob.current_frame > 0 { sx += unit_w_px * k * (ob.current_frame as f64); }
        let dst = WorldRect { x: ob.x, y: ob.y, width: ob.width, height: ob.height };
        cmds.push(sprite_cmd(sheet, sx, sp.y, unit_w_px * size, h_px, dst, vp, hdpi, 1.0));
    }

    let is_duck_draw = dino.ducking && dino.status != DinoAnimStatus::Crashed;
    let w_px = if is_duck_draw { 59.0 } else { 44.0 };
    let w_m = if is_duck_draw { DINO_WIDTH_DUCK } else { DINO_WIDTH };
    let frame_x = dino.status.sprite_x(dino.current_frame);
    let draw_x = if dino.ducking && dino.status == DinoAnimStatus::Crashed { dino.x + METERS_PER_PX } else { dino.x };
    let dino_dst = WorldRect { x: draw_x, y: dino.y, width: w_m, height: DINO_HEIGHT };
    cmds.push(sprite_cmd(sheet, def.trex.x + frame_x * k, def.trex.y, w_px, 47.0, dino_dst, vp, hdpi, 1.0));

    push_score_hud(&mut cmds, meter, def, vp, hdpi, sheet);
    if crashed {
        push_game_over_panel(&mut cmds, def, vp, hdpi, sheet);
    }
    cmds
}
