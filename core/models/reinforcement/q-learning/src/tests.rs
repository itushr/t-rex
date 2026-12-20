use crate::{QConfig, QLearningAgent};
use rl_shared::{ParamValue, RlAgent, Transition};

#[test]
fn q_learning_updates_policy_and_predicts_best_action() {
    let mut agent = QLearningAgent::new(QConfig {
        actions: vec!["stand".into(), "jump".into(), "duck".into()],
        alpha: 0.5,
        gamma: 0.9,
        epsilon: 0.0,
        epsilon_enabled: false,
        n_step: 1,
        seed: Some(42),
        ..QConfig::default()
    });

    agent.record_step(Transition {
        state: "0-8|ground_low|narrow|clear".into(),
        action: "jump".into(),
        reward: 1.0,
        next_state: "none|none|none|clear".into(),
        next_valid_actions: vec!["stand".into(), "jump".into(), "duck".into()],
        done: false,
    });
    agent.record_step(Transition {
        state: "0-8|ground_low|narrow|clear".into(),
        action: "stand".into(),
        reward: -10.0,
        next_state: "0-8|ground_low|narrow|clear".into(),
        next_valid_actions: vec![],
        done: true,
    });

    assert_eq!(agent.predict("0-8|ground_low|narrow|clear", &[]), "jump");
    assert_eq!(agent.predict("0-8|ground_low|narrow|clear", &["stand".into(), "duck".into()]), "duck");
}

#[test]
fn episode_end_flushes_pending_and_decays_epsilon() {
    let mut agent = QLearningAgent::new(QConfig {
        alpha: 0.5,
        gamma: 0.9,
        epsilon: 1.0,
        min_epsilon: 0.1,
        epsilon_decay: 0.5,
        n_step: 1,
        drop_dead_frame: false,
        seed: Some(7),
        ..QConfig::default()
    });

    let chosen = agent.select_action("s1", &["stand".into(), "jump".into()]);
    assert!(agent.last_predicted_action().is_some());
    agent.end_episode(-10.0);

    assert!((agent.exploration.epsilon - 0.5).abs() < 1e-9);
    let policy = agent.export_policy_json();
    let q_val = policy["s1"][&chosen].as_f64().unwrap();
    assert!((q_val - (-5.0)).abs() < 1e-6);
}

#[test]
fn policy_roundtrip_and_param_updates() {
    let mut a1 = QLearningAgent::new(QConfig { seed: Some(1), ..QConfig::default() });
    a1.set_param("alpha", ParamValue::Number(0.25)).unwrap();
    a1.set_param("nStep", ParamValue::Number(4.0)).unwrap();
    assert_eq!(a1.get_param("alpha"), Some(ParamValue::Number(0.25)));
    assert_eq!(a1.get_param("nStep"), Some(ParamValue::Number(4.0)));

    a1.update_direct("s_test", "jump", 2.0, "s_next", true, &[]);
    let exported = a1.export_policy_json().to_string();

    let mut a2 = QLearningAgent::new(QConfig::default());
    a2.import_policy_json(&exported).unwrap();
    assert_eq!(a2.predict("s_test", &[]), "jump");
    assert_eq!(a2.table.len(), 1);
}
