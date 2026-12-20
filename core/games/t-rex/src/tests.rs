use crate::{TrexGame, TrexSettings};
use game_shared::{GameEngine, GameStatus, SettingValue, step_time_scaled};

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

#[test]
fn time_scaled_speed_preserves_exact_jump_and_run_physics() {
    let mut g1 = TrexGame::new(TrexSettings::interactive(), Some(99));
    let mut g3 = TrexGame::new(TrexSettings::interactive(), Some(99));
    g3.set_setting("speed", SettingValue::Number(3.0)).unwrap();

    g1.start();
    g3.start();
    g1.dispatch_control("jump", true).unwrap();
    g3.dispatch_control("jump", true).unwrap();

    for _ in 0..15 {
        step_time_scaled(&mut g1, 1.0 / 60.0);
    }
    for _ in 0..5 {
        step_time_scaled(&mut g3, 1.0 / 60.0);
    }

    assert!((g1.dino.y - g3.dino.y).abs() < 1e-9);
    assert!((g1.dino.jump_velocity - g3.dino.jump_velocity).abs() < 1e-9);
    assert_eq!(g1.dino.jumping, g3.dino.jumping);
    assert!((g1.distance_ran - g3.distance_ran).abs() < 1e-9);
    assert!((g1.current_speed - g3.current_speed).abs() < 1e-9);
}
