use crate::derived::ast::{Expr, Value};
use crate::derived::parser::parse_expr;
use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum PointsSpec {
    Number(f64),
    Expr(String),
}

impl PointsSpec {
    fn compile(self) -> Result<Expr, String> {
        match self {
            Self::Number(n) => Ok(Expr::Lit(Value::Number(n))),
            Self::Expr(s) => parse_expr(&s),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct RewardRuleObj {
    pub event: Option<String>,
    pub when: Option<String>,
    pub points: PointsSpec,
    #[serde(default = "default_true")]
    pub enabled: bool,
}

fn default_true() -> bool {
    true
}

/// Compiled reward rule matching either a discrete game event, a feature condition, or both.
#[derive(Debug, Clone)]
pub struct RewardRule {
    pub event: Option<String>,
    pub when: Option<Expr>,
    pub points: Expr,
}

impl RewardRuleObj {
    fn compile(self, fallback_event: Option<String>) -> Result<Option<RewardRule>, String> {
        if !self.enabled {
            return Ok(None);
        }
        let event = self.event.or_else(|| if self.when.is_none() { fallback_event } else { None });
        if event.is_none() && self.when.is_none() {
            return Err("Reward rule must specify 'event' and/or 'when'".into());
        }
        let when = match self.when {
            Some(s) if !s.trim().is_empty() => Some(parse_expr(&s)?),
            _ => None,
        };
        Ok(Some(RewardRule { event, when, points: self.points.compile()? }))
    }
}

/// Parses a JSON array of rule objects or a JSON object `{ event: points | ruleObj }`.
pub fn parse_rules_json(json_str: &str) -> Result<Vec<RewardRule>, String> {
    let raw: serde_json::Value =
        serde_json::from_str(json_str).map_err(|e| format!("Invalid reward policy JSON: {e}"))?;
    let mut rules = Vec::new();
    match raw {
        serde_json::Value::Array(arr) => {
            for item in arr {
                let spec: RewardRuleObj =
                    serde_json::from_value(item).map_err(|e| format!("Invalid reward rule: {e}"))?;
                if let Some(r) = spec.compile(None)? {
                    rules.push(r);
                }
            }
        }
        serde_json::Value::Object(map) => {
            for (key, val) in map {
                if let Some(n) = val.as_f64() {
                    rules.push(RewardRule { event: Some(key), when: None, points: Expr::Lit(Value::Number(n)) });
                } else if let Some(expr_s) = val.as_str() {
                    rules.push(RewardRule { event: Some(key), when: None, points: parse_expr(expr_s)? });
                } else {
                    let spec: RewardRuleObj = serde_json::from_value(val)
                        .map_err(|e| format!("Invalid reward rule '{key}': {e}"))?;
                    if let Some(r) = spec.compile(Some(key))? {
                        rules.push(r);
                    }
                }
            }
        }
        _ => return Err("Reward policy must be a JSON object or array".into()),
    }
    Ok(rules)
}
