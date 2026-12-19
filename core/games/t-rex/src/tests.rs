use crate::{TrexGame, TrexSettings};
use game_shared::{GameEngine, GameStatus, SettingValue};

#[test]
fn headless_simulation_runs_without_rendering_and_emits_events() {
    let mut game = TrexGame::new(TrexSettings::headless(), Some(42));
    assert_eq!(game.status(), GameStatus::Waiting);
    assert_eq!(game.get_setting("rendering"), Some(SettingValue::Bool(false)));

    game.start();
    assert_eq!(game.status(), GameStatus::Playing);
    assert_eq!(game.drain_events()[0].name, "started");

    assert!(game.dispatch_control("jump", true).is_ok());
    assert!(game.dino.jumping);
    assert_eq!(game.drain_events()[0].name, "jump");

    for _ in 0..400 {
        game.step(1.0 / 60.0);
        if game.status() == GameStatus::GameOver {
            break;
        }
    }
    let obs = game.observation_vector();
    assert_eq!(obs.len(), game.observation_keys().len());
    assert!(game.distance_ran > 0.0);
}

#[test]
fn settings_toggle_obstacles_and_speed() {
    let mut game = TrexGame::new(TrexSettings::headless(), Some(7));
    game.set_setting("cactus", SettingValue::Bool(false)).unwrap();
    game.set_setting("bird", SettingValue::Bool(true)).unwrap();
    game.set_setting("speed", SettingValue::Number(2.0)).unwrap();

    game.start();
    for _ in 0..250 {
        game.step(1.0 / 60.0);
        if !game.obstacles.is_empty() {
            break;
        }
    }
    assert!(!game.obstacles.is_empty());
    assert!(game.obstacles.iter().all(|o| o.kind.is_bird()));
}

#[test]
fn lifecycle_pause_resume_restart() {
    let mut game = TrexGame::headless();
    game.start();
    game.step(0.5);
    let d1 = game.distance_ran;
    game.pause();
    assert_eq!(game.status(), GameStatus::Paused);
    game.step(0.5);
    assert_eq!(game.distance_ran, d1);
    game.resume();
    assert_eq!(game.status(), GameStatus::Playing);
    game.restart();
    assert_eq!(game.distance_ran, 0.0);
}
