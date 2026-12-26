use crate::derived::ast::Value;
use crate::derived::eval::eval_expr;
use crate::events::{EventValue, GameEvent};
use crate::reward::spec::{RewardRule, parse_rules_json};
use std::collections::{HashMap, HashSet};

/// Compiled reward policy supporting event-based and feature-condition rules.
#[derive(Debug, Default, Clone)]
pub struct RewardPolicy {
    rules: Vec<RewardRule>,
}

impl RewardPolicy {
    pub fn from_json(json_str: &str) -> Result<Self, String> {
        Ok(Self { rules: parse_rules_json(json_str)? })
    }

    pub fn is_empty(&self) -> bool {
        self.rules.is_empty()
    }

    /// Validates that every identifier referenced in `when` or `points` expressions
    /// is in `allowed` (event rules may also reference `"event"` and `"value"`).
    pub fn validate_vars(&self, allowed: &HashSet<String>) -> Result<(), String> {
        let mut refs = Vec::new();
        for rule in &self.rules {
            let is_event = rule.event.is_some();
            if let Some(ref cond) = rule.when {
                refs.clear();
                cond.collect_vars(&mut refs);
                for var in &refs {
                    let event_builtin = is_event && (var == "event" || var == "value");
                    if !event_builtin && !allowed.contains(var) {
                        return Err(format!(
                            "Observation or variable '{var}' is not allowed in reward expression"
                        ));
                    }
                }
            }
            refs.clear();
            rule.points.collect_vars(&mut refs);
            for var in &refs {
                let event_builtin = is_event && (var == "event" || var == "value");
                if !event_builtin && !allowed.contains(var) {
                    return Err(format!(
                        "Observation or variable '{var}' is not allowed in reward points expression"
                    ));
                }
            }
        }
        Ok(())
    }

    /// Evaluates all event-triggered reward rules against emitted `events`.
    pub fn eval_events(&self, events: &[GameEvent], base_env: &HashMap<String, Value>) -> f64 {
        if self.rules.is_empty() || events.is_empty() {
            return 0.0;
        }
        let mut total = 0.0;
        for ev in events {
            let mut ev_env: Option<HashMap<String, Value>> = None;
            for rule in &self.rules {
                if rule.event.as_deref() != Some(ev.name) {
                    continue;
                }
                let env = ev_env.get_or_insert_with(|| extend_with_event(base_env, ev));
                if rule.when.as_ref().map(|c| eval_expr(c, env).as_bool()).unwrap_or(true) {
                    total += eval_expr(&rule.points, env).as_f64();
                }
            }
        }
        total
    }

    /// Evaluates all condition-only reward rules (those without an `event` trigger).
    pub fn eval_conditions(&self, env: &HashMap<String, Value>) -> f64 {
        let mut total = 0.0;
        for rule in &self.rules {
            if rule.event.is_some() {
                continue;
            }
            if let Some(cond) = &rule.when {
                if eval_expr(cond, env).as_bool() {
                    total += eval_expr(&rule.points, env).as_f64();
                }
            }
        }
        total
    }
}

fn extend_with_event(base: &HashMap<String, Value>, ev: &GameEvent) -> HashMap<String, Value> {
    let mut env = base.clone();
    env.insert("event".into(), Value::Text(ev.name.into()));
    env.insert("value".into(), Value::Number(ev.value));
    for f in &ev.fields {
        let v = match &f.value {
            EventValue::Bool(b) => Value::Bool(*b),
            EventValue::Number(n) => Value::Number(*n),
            EventValue::Text(s) => Value::Text(s.clone()),
        };
        env.insert(f.key.into(), v);
    }
    env
}
