use crate::game::TrexGame;
use game_shared::{ControlDescriptor, ControlKind, GameEngine, GameEvent, GameStatus};

pub fn controls_schema() -> Vec<ControlDescriptor> {
    vec![
        ControlDescriptor { name: "jump", kind: ControlKind::Trigger, description: "Start jump" },
        ControlDescriptor { name: "releaseJump", kind: ControlKind::Trigger, description: "Release jump early" },
        ControlDescriptor { name: "duck", kind: ControlKind::Hold, description: "Hold/release duck" },
        ControlDescriptor { name: "stand", kind: ControlKind::Trigger, description: "Stop ducking" },
    ]
}

pub fn valid_controls(game: &TrexGame) -> Vec<&'static str> {
    if game.dino.jumping { vec!["duck", "releaseJump", "stand"] } else { vec!["stand", "jump", "duck"] }
}

/// Handles control inputs (`jump`, `releaseJump`, `duck`, `stand`, `none`).
pub fn apply_control(game: &mut TrexGame, name: &str, active: bool) -> Result<(), String> {
    match name {
        "jump" => {
            if !active { game.dino.end_jump(); return Ok(()); }
            if game.status == GameStatus::Waiting { game.start(); }
            if game.status == GameStatus::Playing && !game.dino.jumping && !game.dino.ducking {
                let speed = game.eff_speed();
                if game.dino.start_jump(speed) {
                    if game.settings.core.sound { game.audio.play("press"); }
                    game.events.push(GameEvent::new("jump", 1.0));
                }
            }
        }
        "releaseJump" | "release_jump" if game.status == GameStatus::Playing => game.dino.end_jump(),
        "releaseJump" | "release_jump" => {}
        "duck" if game.status != GameStatus::Playing => {}
        "duck" if active => {
            if game.dino.jumping { game.dino.set_speed_drop(); }
            else if !game.dino.ducking {
                game.dino.set_duck(true);
                game.events.push(GameEvent::new("duck", 1.0));
            }
        }
        "duck" | "stand" | "none" => { game.dino.speed_drop = false; game.dino.set_duck(false); }
        _ => return Err(format!("Unknown control '{name}'")),
    }
    Ok(())
}
