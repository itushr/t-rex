use std::collections::BTreeSet;

use serde_json::{Map, Value};

pub struct GameplayCsvSummary {
    pub csv: String,
    pub columns: Vec<String>,
    pub features: Vec<String>,
    pub actions: Vec<String>,
}

pub struct DatasetCsvSummary {
    pub csv: String,
    pub features: Vec<String>,
    pub samples_count: usize,
}

fn escape_csv_cell(value: Option<&Value>) -> String {
    let Some(val) = value else {
        return String::new();
    };
    let s = match val {
        Value::Null => return String::new(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => {
            if let Some(f) = n.as_f64() {
                if !f.is_finite() {
                    return String::new();
                }
            }
            n.to_string()
        }
        Value::String(st) => st.clone(),
        Value::Array(_) | Value::Object(_) => val.to_string(),
    };
    if s.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", s.replace('"', "\"\""))
    } else {
        s
    }
}

fn parse_csv_records(raw_csv: &str) -> Result<Vec<Vec<String>>, String> {
    let mut rows: Vec<Vec<String>> = Vec::new();
    let mut row: Vec<String> = Vec::new();
    let mut field = String::new();
    let mut in_quotes = false;
    let chars: Vec<char> = raw_csv.chars().collect();
    let mut i = 0;

    while i < chars.len() {
        let ch = chars[i];
        if in_quotes {
            if ch == '"' {
                if i + 1 < chars.len() && chars[i + 1] == '"' {
                    field.push('"');
                    i += 2;
                    continue;
                }
                in_quotes = false;
            } else {
                field.push(ch);
            }
            i += 1;
            continue;
        }

        match ch {
            '"' => in_quotes = true,
            ',' => {
                row.push(std::mem::take(&mut field));
            }
            '\n' => {
                row.push(std::mem::take(&mut field));
                if row.iter().any(|c| !c.is_empty()) {
                    rows.push(std::mem::take(&mut row));
                } else {
                    row.clear();
                }
            }
            '\r' => {}
            _ => field.push(ch),
        }
        i += 1;
    }

    if in_quotes {
        return Err("Malformed CSV: unterminated quoted field".to_string());
    }
    if !field.is_empty() || !row.is_empty() {
        row.push(field);
        if row.iter().any(|c| !c.is_empty()) {
            rows.push(row);
        }
    }
    Ok(rows)
}

/// Validates a pre-built dataset CSV and extracts header features and row count.
pub fn summarize_dataset_csv(raw_csv: &str) -> Result<DatasetCsvSummary, String> {
    let normalized = raw_csv.trim();
    if normalized.is_empty() {
        return Err("Dataset CSV cannot be empty".to_string());
    }

    let rows = parse_csv_records(normalized)?;
    if rows.len() < 2 {
        return Err("Dataset CSV must include a header and at least one row".to_string());
    }

    let columns: Vec<String> = rows[0]
        .iter()
        .map(|c| c.trim().to_string())
        .filter(|c| !c.is_empty())
        .collect();
    if columns.is_empty() {
        return Err("Dataset CSV header contains no columns".to_string());
    }

    let features: Vec<String> = columns
        .iter()
        .filter(|c| c.as_str() != "action")
        .cloned()
        .collect();
    if features.is_empty() {
        return Err("Dataset CSV must contain at least one feature column".to_string());
    }

    Ok(DatasetCsvSummary {
        csv: format!("{normalized}\n"),
        features,
        samples_count: rows.len() - 1,
    })
}

/// Serializes sample objects to RFC-4180 CSV and summarizes columns/features/actions.
pub fn serialize_samples_to_csv(
    samples: &[Map<String, Value>],
    selected_features: Option<&[String]>,
) -> GameplayCsvSummary {
    let mut columns: Vec<String> = Vec::new();
    let push_unique = |cols: &mut Vec<String>, k: &str| {
        if !cols.iter().any(|existing| existing == k) {
            cols.push(k.to_string());
        }
    };

    if let Some(selected) = selected_features.filter(|s| !s.is_empty()) {
        for col in selected {
            push_unique(&mut columns, col);
        }
        if samples.iter().any(|row| row.contains_key("action")) {
            push_unique(&mut columns, "action");
        }
    } else {
        for row in samples {
            for key in row.keys() {
                push_unique(&mut columns, key);
            }
        }
    }

    let features: Vec<String> = columns
        .iter()
        .filter(|c| c.as_str() != "action")
        .cloned()
        .collect();

    let mut action_set = BTreeSet::new();
    let mut lines = Vec::with_capacity(samples.len() + 1);
    lines.push(
        columns
            .iter()
            .map(|c| escape_csv_cell(Some(&Value::String(c.clone()))))
            .collect::<Vec<_>>()
            .join(","),
    );

    for row in samples {
        if let Some(raw_action) = row.get("action").filter(|v| !v.is_null()) {
            let s = match raw_action {
                Value::String(st) => st.trim().to_lowercase(),
                other => other.to_string().trim().to_lowercase(),
            };
            if !s.is_empty() {
                action_set.insert(s);
            }
        }
        let line = columns
            .iter()
            .map(|col| escape_csv_cell(row.get(col)))
            .collect::<Vec<_>>()
            .join(",");
        lines.push(line);
    }

    GameplayCsvSummary {
        csv: format!("{}\n", lines.join("\n")),
        columns,
        features,
        actions: action_set.into_iter().collect(),
    }
}
