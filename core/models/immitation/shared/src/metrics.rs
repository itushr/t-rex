use std::collections::BTreeMap;

/// Rounds a floating-point value to 4 decimal places for compact JSON output.
pub fn round4(v: f64) -> f64 {
    if !v.is_finite() {
        return 0.0;
    }
    (v * 10_000.0).round() / 10_000.0
}

/// Computes weighted Gini impurity: `1 - sum_c (w_c / total)^2`.
pub fn gini_impurity(weights: &[f64], total: f64) -> f64 {
    if total <= 0.0 {
        return 0.0;
    }
    let mut sum_sq = 0.0;
    for &w in weights {
        if w > 0.0 {
            let p = w / total;
            sum_sq += p * p;
        }
    }
    (1.0 - sum_sq).max(0.0)
}

/// Computes weighted Shannon entropy (base 2): `-sum_c p_c * log2(p_c)`.
pub fn entropy(weights: &[f64], total: f64) -> f64 {
    if total <= 0.0 {
        return 0.0;
    }
    let mut h = 0.0;
    for &w in weights {
        if w > 0.0 {
            let p = w / total;
            h -= p * p.log2();
        }
    }
    h.max(0.0)
}

/// Converts raw per-class counts into a normalized probability map.
pub fn class_distribution(classes: &[String], counts: &[usize]) -> BTreeMap<String, f64> {
    let total: usize = counts.iter().sum();
    let mut dist = BTreeMap::new();
    for (cls, &cnt) in classes.iter().zip(counts.iter()) {
        let p = if total == 0 {
            0.0
        } else {
            round4(cnt as f64 / total as f64)
        };
        dist.insert(cls.clone(), p);
    }
    dist
}

/// Computes classification accuracy (`correct / total`) in `[0.0, 1.0]`.
pub fn accuracy_score(expected: &[usize], predicted: &[usize]) -> f64 {
    if expected.is_empty() || expected.len() != predicted.len() {
        return 0.0;
    }
    let correct = expected
        .iter()
        .zip(predicted.iter())
        .filter(|(a, b)| a == b)
        .count();
    round4(correct as f64 / expected.len() as f64)
}
