use crate::derived::ast::Value;
use crate::derived::DerivedContext;
use crate::observations::ObservationMap;

fn sample_obs() -> ObservationMap {
    let mut m = ObservationMap::with_capacity(8);
    m.push_number("speed", 10.0);
    m.push_number("dino_x", 1.0);
    m.push_number("obstacle1_x", 3.0);
    m.push_number("obstacle1_y", 1.5);
    m.push_number("obstacle1_width", 0.5);
    m.push_number("obstacle1_size", 2.0);
    m.push_text("obstacle1_type", "PTERODACTYL");
    m.push_number("obstacle2_x", 6.0);
    m
}

#[test]
fn evaluates_arithmetic_multi_obs_and_chaining() {
    let mut ctx = DerivedContext::default();
    ctx.set_features_json(r#"{
        "speed_2x": "speed * 2",
        "dist": "max(0, obstacle1_x - dino_x)",
        "time_to_impact": "obstacle1_x < 0 || speed <= 0 ? -1 : dist / speed",
        "mod_check": "speed % 3"
    }"#).unwrap();

    let feats = ctx.eval_features(&sample_obs());
    let get = |k: &str| feats.iter().find(|(n, _)| n == k).unwrap().1.as_f64();
    assert!((get("speed_2x") - 20.0).abs() < 1e-9);
    assert!((get("dist") - 2.0).abs() < 1e-9);
    assert!((get("time_to_impact") - 0.2).abs() < 1e-9);
    assert!((get("mod_check") - 1.0).abs() < 1e-9);
}

#[test]
fn evaluates_discrete_multi_condition_and_state_key() {
    let mut ctx = DerivedContext::default();
    ctx.set_features_json(r#"{
        "time_to_impact": "obstacle1_x < 0 || speed <= 0 ? -1 : max(0, obstacle1_x - dino_x) / speed"
    }"#).unwrap();
    ctx.set_state_json(r#"{
        "tti_bucket": {
            "discrete": [
                { "when": "obstacle1_x < 0", "value": "none" },
                { "when": "time_to_impact < 0.15", "value": "0-8" },
                { "when": "time_to_impact < 0.25", "value": "9-14" }
            ],
            "default": "29+"
        },
        "zone": {
            "discrete": [
                { "when": "obstacle1_type == 'PTERODACTYL' && obstacle1_y <= 1.1", "value": "air_high" },
                { "when": "obstacle1_type == 'PTERODACTYL' && obstacle1_y <= 1.7", "value": "air_mid" }
            ],
            "default": "ground_low"
        },
        "custom_bucket": {
            "discrete": [
                { "when": "obstacle1_x < 10 && speed > obstacle1_x && obstacle2_x > 4", "value": 1 },
                { "when": "obstacle1_x < 20", "value": 2 }
            ],
            "default": 3
        }
    }"#).unwrap();

    let state = ctx.eval_state(&sample_obs());
    assert_eq!(state[0], ("tti_bucket".into(), Value::Text("9-14".into())));
    assert_eq!(state[1], ("zone".into(), Value::Text("air_mid".into())));
    assert_eq!(state[2], ("custom_bucket".into(), Value::Number(1.0)));
    assert_eq!(ctx.eval_state_key(&sample_obs()), "9-14|air_mid|1");
}

#[test]
fn variables_feed_both_imitation_features_and_rl_state() {
    let mut ctx = DerivedContext::default();
    ctx.set_variables_json(r#"{
        "dist": "max(0, obstacle1_x - dino_x)",
        "tti": "speed <= 0 ? -1 : dist / speed"
    }"#).unwrap();
    ctx.set_features_json(r#"{
        "tti_scaled": "tti * 10"
    }"#).unwrap();
    ctx.set_state_json(r#"{
        "tti_bucket": {
            "discrete": [
                { "when": "tti < 0.25", "value": "close" }
            ],
            "default": "far"
        }
    }"#).unwrap();

    let vars = ctx.eval_variables(&sample_obs());
    assert!((vars[0].1.as_f64() - 2.0).abs() < 1e-9);
    assert!((vars[1].1.as_f64() - 0.2).abs() < 1e-9);

    let feats = ctx.eval_features(&sample_obs());
    assert!((feats[0].1.as_f64() - 2.0).abs() < 1e-9);

    assert_eq!(ctx.eval_state_key(&sample_obs()), "close");
}

#[test]
fn allowed_observations_bans_unlisted_obs_in_variables_features_states_and_rewards() {
    use crate::reward::RewardPolicy;

    let mut ctx = DerivedContext::default();
    ctx.set_allowed_observations(Some(vec!["speed".into(), "dino_x".into()]));

    // Allowed observation works in variables
    ctx.set_variables_json(r#"{ "double_speed": "speed * 2" }"#).unwrap();
    // Banned observation rejected in variables
    assert!(ctx.set_variables_json(r#"{ "bad": "obstacle1_x" }"#).is_err());
    // Banned observation rejected in features & states
    assert!(ctx.set_features_json(r#"{ "bad": "obstacle1_x" }"#).is_err());
    assert!(ctx.set_state_json(r#"{ "bad": "obstacle1_y" }"#).is_err());

    // Defined variable is allowed in state
    ctx.set_state_json(r#"{ "s": "double_speed > 5" }"#).unwrap();

    // Banned observation rejected in reward policy
    let scope = ctx.reward_allowed_vars().unwrap();
    let bad_reward = RewardPolicy::from_json(r#"[{ "when": "obstacle1_x > 0", "points": 1 }]"#).unwrap();
    assert!(bad_reward.validate_vars(&scope).is_err());

    let ok_reward = RewardPolicy::from_json(r#"[{ "when": "s && speed > 1", "points": 1 }]"#).unwrap();
    assert!(ok_reward.validate_vars(&scope).is_ok());
}
