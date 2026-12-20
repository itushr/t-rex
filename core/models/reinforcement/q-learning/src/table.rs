use rl_shared::round4;
use serde_json::{Map, Value, json};
use std::collections::HashMap;

/// Sparse tabular Q-value store mapping discrete state keys to action Q-values.
#[derive(Debug, Default, Clone)]
pub struct QTable {
    rows: HashMap<String, HashMap<String, f64>>,
}

impl QTable {
    pub fn get_or_init(&mut self, state: &str, actions: &[String]) -> &mut HashMap<String, f64> {
        self.rows.entry(state.to_string()).or_insert_with(|| {
            actions.iter().map(|a| (a.clone(), 0.0)).collect()
        })
    }

    pub fn predict(&mut self, state: &str, actions: &[String], valid: &[String]) -> String {
        let vals = self.get_or_init(state, actions);
        let allowed = if valid.is_empty() { actions } else { valid };
        let mut best = allowed.first().cloned().unwrap_or_default();
        let mut max_v = f64::NEG_INFINITY;
        for a in allowed {
            let v = *vals.get(a).unwrap_or(&0.0);
            if v > max_v { max_v = v; best = a.clone(); }
        }
        best
    }

    pub fn max_q(&mut self, state: &str, actions: &[String], valid: &[String]) -> f64 {
        let vals = self.get_or_init(state, actions);
        let allowed = if valid.is_empty() { actions } else { valid };
        allowed.iter().map(|a| *vals.get(a).unwrap_or(&0.0)).reduce(f64::max).unwrap_or(0.0)
    }

    pub fn update_q(&mut self, state: &str, actions: &[String], action: &str, alpha: f64, target: f64) -> f64 {
        let vals = self.get_or_init(state, actions);
        let cur = *vals.get(action).unwrap_or(&0.0);
        let updated = round4(cur + alpha * (target - cur));
        vals.insert(action.to_string(), updated);
        updated
    }

    pub fn len(&self) -> usize { self.rows.len() }
    pub fn clear(&mut self) { self.rows.clear(); }

    pub fn to_raw_json(&self, actions: &[String]) -> Value {
        let mut out = Map::new();
        for (state, vals) in &self.rows {
            let mut row = Map::new();
            for a in actions { row.insert(a.clone(), json!(*vals.get(a).unwrap_or(&0.0))); }
            out.insert(state.clone(), Value::Object(row));
        }
        Value::Object(out)
    }

    pub fn from_raw_json(&mut self, json_str: &str) -> Result<(), String> {
        self.rows = serde_json::from_str(json_str).map_err(|e| format!("Invalid Q-table JSON: {e}"))?;
        Ok(())
    }

    pub fn inspect_json(&self, actions: &[String], epsilon: f64) -> Value {
        let mut entries = Vec::with_capacity(self.rows.len());
        let mut action_counts: HashMap<String, usize> = HashMap::new();
        let mut sum_max_q = 0.0;
        for (state, vals) in &self.rows {
            let mut best = actions.first().cloned().unwrap_or_default();
            let mut best_v = f64::NEG_INFINITY;
            let mut row = Map::new();
            for a in actions {
                let v = *vals.get(a).unwrap_or(&0.0);
                row.insert(a.clone(), json!(v));
                if v > best_v { best_v = v; best = a.clone(); }
            }
            if !best_v.is_finite() { best_v = 0.0; }
            sum_max_q += best_v;
            *action_counts.entry(best.clone()).or_insert(0) += 1;
            entries.push(json!({ "stateKey": state, "values": row, "bestAction": best, "bestValue": best_v }));
        }
        let avg = if entries.is_empty() { 0.0 } else { round4(sum_max_q / entries.len() as f64) };
        json!({
            "entries": entries,
            "epsilon": epsilon,
            "summary": { "totalStates": entries.len(), "averageMaxQ": avg, "epsilon": epsilon, "actionCounts": action_counts },
        })
    }
}
