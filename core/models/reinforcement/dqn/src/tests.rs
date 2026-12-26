use crate::{DqnAgent, DqnConfig};
use rl_shared::{ParamValue, RlAgent, Transition};

#[test]
fn dqn_learns_simple_state_action_mapping_and_roundtrips() {
    let mut agent = DqnAgent::new(DqnConfig {
        actions: vec!["stand".into(), "jump".into(), "duck".into()],
        learning_rate: 0.01,
        gamma: 0.0,
        hidden_units: 16,
        input_dim: 16,
        batch_size: 8,
        replay_capacity: 500,
        target_sync_steps: 10,
        epsilon: 0.0,
        min_epsilon: 0.0,
        epsilon_decay: 1.0,
        epsilon_enabled: false,
        drop_dead_frame: true,
        seed: Some(42),
    });

    let all: Vec<String> = vec!["stand".into(), "jump".into(), "duck".into()];
    for _ in 0..80 {
        for (state, good) in [
            ("near|ground", "jump"),
            ("near|air", "duck"),
            ("far|none", "stand"),
        ] {
            for act in &all {
                let reward = if act == good { 1.0 } else { -1.0 };
                agent.record_step(Transition {
                    state: state.into(),
                    action: act.clone(),
                    reward,
                    next_state: "far|none".into(),
                    next_valid_actions: all.clone(),
                    done: true,
                });
            }
        }
    }

    assert_eq!(agent.predict("near|ground", &all), "jump");
    assert_eq!(agent.predict("near|air", &all), "duck");
    assert_eq!(agent.predict("far|none", &all), "stand");

    let exported = agent.export_policy_json().to_string();
    let mut restored = DqnAgent::new(DqnConfig::default());
    restored.import_policy_json(&exported).unwrap();

    assert_eq!(restored.predict("near|ground", &all), "jump");
    assert_eq!(restored.predict("near|air", &all), "duck");
    assert_eq!(restored.predict("far|none", &all), "stand");
}

#[test]
fn dqn_params_get_and_set() {
    let mut agent = DqnAgent::new(DqnConfig::default());
    agent.set_param("learningRate", ParamValue::Number(0.005)).unwrap();
    agent.set_param("batchSize", ParamValue::Number(16.0)).unwrap();
    agent.set_param("hiddenUnits", ParamValue::Number(24.0)).unwrap();
    assert_eq!(agent.get_param("learningRate"), Some(ParamValue::Number(0.005)));
    assert_eq!(agent.get_param("batchSize"), Some(ParamValue::Number(16.0)));
    assert_eq!(agent.get_param("hiddenUnits"), Some(ParamValue::Number(24.0)));
}
