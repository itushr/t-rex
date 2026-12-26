use crate::derived::ast::{Expr, Value};
use crate::derived::eval::eval_expr;
use crate::derived::spec::ExprSpec;
use std::collections::{HashMap, HashSet};

#[derive(Debug, Default, Clone)]
pub struct DerivedPipeline {
    entries: Vec<(String, Expr)>,
}

impl DerivedPipeline {
    /// Compiles a JSON object (`{ name: exprSpec }`) or array (`[{ name, expr }]`) into a pipeline.
    pub fn from_json(json_str: &str) -> Result<Self, String> {
        let raw: serde_json::Value =
            serde_json::from_str(json_str).map_err(|e| format!("Invalid spec JSON: {e}"))?;
        let mut entries = Vec::new();
        match raw {
            serde_json::Value::Object(map) => {
                for (name, val) in map {
                    let spec: ExprSpec = serde_json::from_value(val)
                        .map_err(|e| format!("Invalid spec for '{name}': {e}"))?;
                    entries.push((name, spec.compile()?));
                }
            }
            serde_json::Value::Array(arr) => {
                for item in arr {
                    let name = item
                        .get("name")
                        .and_then(|v| v.as_str())
                        .ok_or("Missing 'name' in spec item")?
                        .to_string();
                    let expr_val = item.get("expr").cloned().unwrap_or(item);
                    let spec: ExprSpec = serde_json::from_value(expr_val)
                        .map_err(|e| format!("Invalid spec for '{name}': {e}"))?;
                    entries.push((name, spec.compile()?));
                }
            }
            _ => return Err("Spec must be a JSON object or array".into()),
        }
        Ok(Self { entries })
    }

    pub fn keys(&self) -> Vec<&str> {
        self.entries.iter().map(|(k, _)| k.as_str()).collect()
    }

    /// Validates that every identifier referenced in this pipeline is in `allowed`
    /// or defined by an earlier entry in the same pipeline.
    pub fn validate_vars(&self, allowed: &HashSet<String>, label: &str) -> Result<(), String> {
        let mut scope = allowed.clone();
        let mut refs = Vec::new();
        for (name, expr) in &self.entries {
            refs.clear();
            expr.collect_vars(&mut refs);
            for var in &refs {
                if !scope.contains(var) {
                    return Err(format!(
                        "Observation or variable '{var}' is not allowed in {label} '{name}'"
                    ));
                }
            }
            scope.insert(name.clone());
        }
        Ok(())
    }

    pub fn eval(&self, env: &mut HashMap<String, Value>) -> Vec<(String, Value)> {
        let mut out = Vec::with_capacity(self.entries.len());
        for (name, expr) in &self.entries {
            let val = eval_expr(expr, env);
            env.insert(name.clone(), val.clone());
            out.push((name.clone(), val));
        }
        out
    }

    pub fn eval_vector(&self, env: &mut HashMap<String, Value>) -> Vec<f32> {
        self.eval(env).into_iter().map(|(_, v)| v.as_f64() as f32).collect()
    }

    pub fn eval_key(&self, env: &mut HashMap<String, Value>) -> String {
        self.eval(env).into_iter().map(|(_, v)| v.to_key_part()).collect::<Vec<_>>().join("|")
    }
}
