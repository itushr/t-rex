pub fn normalize_train_model_type(raw_model_type: Option<&str>) -> Result<String, String> {
    let raw = raw_model_type
        .unwrap_or("")
        .trim()
        .to_lowercase()
        .replace(['-', ' '], "_");
    let compact = raw.replace('_', "");

    let normalized = match (raw.as_str(), compact.as_str()) {
        ("decision_tree" | "dt", _) | (_, "decisiontree") => "decision_tree",
        ("random_forest" | "rf", _) | (_, "randomforest") => "random_forest",
        ("q_learning" | "q_table", _) | (_, "qlearning" | "qtable") => "q_learning",
        ("dqn" | "deep_q_network" | "q_network", _) | (_, "dqn" | "qnetwork") => "dqn",
        _ => raw.as_str(),
    };

    if normalized == "decision_tree" {
        Ok(normalized.to_string())
    } else {
        Err(format!(
            "Training for model '{}' is not implemented. Supported: decision_tree",
            raw_model_type.unwrap_or("")
        ))
    }
}
