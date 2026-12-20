use crate::derived::DerivedContext;
use crate::events::{EventValue, GameEvent};
use crate::observations::ObservationMap;
use crate::reward::RewardPolicy;

fn sample_obs() -> ObservationMap {
    let mut m = ObservationMap::with_capacity(6);
    m.push_number("speed", 10.0);
    m.push_number("dino_x", 1.0);
    m.push_number("obstacle1_x", 3.0);
    m.push_number("obstacle1_y", 1.0);
    m.push_text("obstacle1_type", "PTERODACTYL");
    m.push_bool("ducking", true);
    m
}

#[test]
fn evaluates_event_and_condition_rewards_from_array() {
    let mut derived = DerivedContext::default();
    derived
        .set_features_json(r#"{ "dist": "max(0, obstacle1_x - dino_x)" }"#)
        .unwrap();
    let policy = RewardPolicy::from_json(
        r#"[
            { "event": "game_over", "points": -10.0 },
            { "event": "obstacle_cleared", "points": 1.5 },
            { "when": "obstacle1_type == 'PTERODACTYL' && obstacle1_y <= 1.1", "points": 10.4 },
            { "when": "dist > 1.0 && ducking", "points": 0.5 },
            { "when": "dist > 100", "points": 99.0 }
        ]"#,
    )
    .unwrap();

    let obs = sample_obs();
    let env = derived.build_env(&obs);
    let evs = vec![
        GameEvent::new("obstacle_cleared", 1.0)
            .with_field("obstacle_type", EventValue::Text("PTERODACTYL".into())),
        GameEvent::new("game_over", 42.0),
    ];

    let ev_pts = policy.eval_events(&evs, &env);
    let cond_pts = policy.eval_conditions(&env);
    assert!((ev_pts - (-8.5)).abs() < 1e-9);
    assert!((cond_pts - 10.9).abs() < 1e-9);
}

#[test]
fn evaluates_object_shorthand_policy() {
    let derived = DerivedContext::default();
    let policy = RewardPolicy::from_json(
        r#"{
            "obstacle_cleared": 1.0,
            "game_over": -10.0,
            "bird_rule": { "when": "obstacle1_type == 'PTERODACTYL' && obstacle1_y <= 1.1", "points": 10.4 },
            "disabled_rule": { "event": "obstacle_cleared", "points": 50.0, "enabled": false }
        }"#,
    )
    .unwrap();

    let env = derived.build_env(&sample_obs());
    let evs = vec![GameEvent::new("obstacle_cleared", 1.0)];
    assert!((policy.eval_events(&evs, &env) - 1.0).abs() < 1e-9);
    assert!((policy.eval_conditions(&env) - 10.4).abs() < 1e-9);
}
