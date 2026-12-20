use crate::{ExplorationConfig, NStepBuffer, Transition};

#[test]
fn nstep_buffer_computes_discounted_return_and_terminal_flush() {
    let mut buf = NStepBuffer::new(3, 0.5);
    let t = |s: &str, r: f64| Transition {
        state: s.into(),
        action: "jump".into(),
        reward: r,
        next_state: "next".into(),
        next_valid_actions: vec!["jump".into()],
        done: false,
    };

    assert!(buf.add(t("s0", 1.0)).is_none());
    assert!(buf.add(t("s1", 2.0)).is_none());
    let popped = buf.add(t("s2", 4.0)).expect("should pop at n=3");
    assert_eq!(popped.state, "s0");
    // G = 1 + 0.5*2 + 0.25*4 + 0.125*8 = 4.0
    assert!((buf.compute_return(&popped, 8.0) - 4.0).abs() < 1e-6);

    let flushed = buf.flush_terminal(-10.0, false);
    assert_eq!(flushed.len(), 2);
    assert_eq!(flushed[1], ("s2".into(), "jump".into(), -10.0));
    // s1 return = 2.0 + 0.5 * (-10.0) = -3.0
    assert_eq!(flushed[0], ("s1".into(), "jump".into(), -3.0));
}

#[test]
fn exploration_decays_and_respects_toggle() {
    let mut exp = ExplorationConfig::new(1.0, 0.1, 0.5, true);
    assert_eq!(exp.effective_epsilon(), 1.0);
    exp.decay();
    assert!((exp.effective_epsilon() - 0.5).abs() < 1e-9);
    exp.enabled = false;
    assert_eq!(exp.effective_epsilon(), 0.0);
    exp.decay();
    exp.enabled = true;
    assert!((exp.effective_epsilon() - 0.5).abs() < 1e-9);
    exp.reset();
    assert_eq!(exp.effective_epsilon(), 1.0);
}
