use crate::config::{ClassWeight, Criterion, DecisionTreeConfig};
use immitation_shared::{ImitationRng, class_distribution, entropy, gini_impurity, round4};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::collections::BTreeMap;

/// Serialized & runtime CART decision tree node compatible with frontend `TreeNode`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionNode {
    pub id: usize,
    pub depth: usize,
    pub is_leaf: bool,
    pub samples: usize,
    pub impurity: f64,
    pub prediction: String,
    pub condition: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub feature_index: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub feature: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub threshold: Option<f64>,
    pub counts: BTreeMap<String, usize>,
    pub distribution: BTreeMap<String, f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub left: Option<Box<DecisionNode>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub right: Option<Box<DecisionNode>>,
}

/// Result of fitting a CART decision tree on an encoded dataset.
#[derive(Debug, Clone)]
pub struct BuiltTree {
    pub root: DecisionNode,
    pub depth: usize,
    pub node_count: usize,
    pub leaf_count: usize,
    pub feature_importances: BTreeMap<String, f64>,
}

struct BuildContext<'a> {
    x: &'a [Vec<f64>],
    y: &'a [usize],
    classes: &'a [String],
    feature_names: &'a [String],
    class_weights: Vec<f64>,
    root_weight_total: f64,
    config: &'a DecisionTreeConfig,
    max_depth: usize,
    max_features: Option<usize>,
    rng: Option<&'a mut ImitationRng>,
    next_id: usize,
    max_reached_depth: usize,
    leaf_count: usize,
    raw_importances: Vec<f64>,
}

impl<'a> BuildContext<'a> {
    fn impurity(&self, weights: &[f64], total: f64) -> f64 {
        match self.config.criterion {
            Criterion::Gini => gini_impurity(weights, total),
            Criterion::Entropy => entropy(weights, total),
        }
    }

    fn build_node(&mut self, indices: &[usize], depth: usize) -> DecisionNode {
        let id = self.next_id;
        self.next_id += 1;
        if depth > self.max_reached_depth {
            self.max_reached_depth = depth;
        }

        let n_classes = self.classes.len();
        let n_samples = indices.len();
        let mut counts = vec![0usize; n_classes];
        let mut weights = vec![0.0f64; n_classes];
        let mut total_w = 0.0f64;

        for &idx in indices {
            let c = self.y[idx];
            counts[c] += 1;
            let w = self.class_weights[c];
            weights[c] += w;
            total_w += w;
        }

        let node_impurity = self.impurity(&weights, total_w);
        let best_cls = argmax_f64(&weights);
        let prediction = self.classes[best_cls].clone();
        let counts_map: BTreeMap<String, usize> = self
            .classes
            .iter()
            .zip(counts.iter())
            .map(|(c, &n)| (c.clone(), n))
            .collect();
        let dist_map = class_distribution(self.classes, &counts);

        let can_split = depth < self.max_depth
            && n_samples >= self.config.min_samples_split.max(2)
            && n_samples >= 2 * self.config.min_samples_leaf.max(1)
            && node_impurity > 1e-12;

        if can_split {
            if let Some((feat_idx, threshold, gain)) =
                self.find_best_split(indices, &weights, total_w, node_impurity)
            {
                let mut left_idx = Vec::with_capacity(n_samples);
                let mut right_idx = Vec::with_capacity(n_samples);
                for &idx in indices {
                    if self.x[idx][feat_idx] <= threshold {
                        left_idx.push(idx);
                    } else {
                        right_idx.push(idx);
                    }
                }

                let min_leaf = self.config.min_samples_leaf.max(1);
                if left_idx.len() >= min_leaf && right_idx.len() >= min_leaf {
                    if self.root_weight_total > 0.0 {
                        self.raw_importances[feat_idx] +=
                            (total_w / self.root_weight_total) * gain;
                    }
                    let left = Box::new(self.build_node(&left_idx, depth + 1));
                    let right = Box::new(self.build_node(&right_idx, depth + 1));
                    let feat_name = self.feature_names[feat_idx].clone();
                    let condition = format!("{feat_name} <= {threshold:.4}");
                    return DecisionNode {
                        id,
                        depth,
                        is_leaf: false,
                        samples: n_samples,
                        impurity: round4(node_impurity),
                        prediction,
                        condition,
                        feature_index: Some(feat_idx),
                        feature: Some(feat_name),
                        threshold: Some(round4(threshold)),
                        counts: counts_map,
                        distribution: dist_map,
                        left: Some(left),
                        right: Some(right),
                    };
                }
            }
        }

        self.leaf_count += 1;
        DecisionNode {
            id,
            depth,
            is_leaf: true,
            samples: n_samples,
            impurity: round4(node_impurity),
            prediction: prediction.clone(),
            condition: format!("Leaf -> {prediction}"),
            feature_index: None,
            feature: None,
            threshold: None,
            counts: counts_map,
            distribution: dist_map,
            left: None,
            right: None,
        }
    }

    fn find_best_split(
        &mut self,
        indices: &[usize],
        parent_weights: &[f64],
        total_w: f64,
        parent_impurity: f64,
    ) -> Option<(usize, f64, f64)> {
        let n_samples = indices.len();
        let n_features = self.feature_names.len();
        let n_classes = self.classes.len();
        let min_leaf = self.config.min_samples_leaf.max(1);

        let candidate_features: Vec<usize> = match (self.max_features, self.rng.as_deref_mut()) {
            (Some(k), Some(rng)) if k > 0 && k < n_features => {
                let mut pool: Vec<usize> = (0..n_features).collect();
                for i in 0..k {
                    let j = i + rng.choose_index(n_features - i);
                    pool.swap(i, j);
                }
                pool.truncate(k);
                pool
            }
            _ => (0..n_features).collect(),
        };

        let mut best: Option<(usize, f64, f64)> = None;
        let mut pairs: Vec<(f64, usize)> = Vec::with_capacity(n_samples);
        let mut left_w = vec![0.0f64; n_classes];
        let mut right_w = vec![0.0f64; n_classes];

        for feat_idx in candidate_features {
            pairs.clear();
            for &idx in indices {
                pairs.push((self.x[idx][feat_idx], self.y[idx]));
            }
            pairs.sort_by(|a, b| a.0.total_cmp(&b.0));

            if (pairs[n_samples - 1].0 - pairs[0].0).abs() <= 1e-12 {
                continue;
            }

            left_w.fill(0.0);
            right_w.copy_from_slice(parent_weights);
            let mut left_total = 0.0f64;
            let mut right_total = total_w;

            for i in 0..(n_samples - 1) {
                let (v_cur, cls) = pairs[i];
                let w = self.class_weights[cls];
                left_w[cls] += w;
                right_w[cls] = (right_w[cls] - w).max(0.0);
                left_total += w;
                right_total = (right_total - w).max(0.0);

                let left_n = i + 1;
                let right_n = n_samples - left_n;
                if left_n < min_leaf || right_n < min_leaf {
                    continue;
                }

                let v_next = pairs[i + 1].0;
                if (v_next - v_cur).abs() <= 1e-12 {
                    continue;
                }

                let imp_left = self.impurity(&left_w, left_total);
                let imp_right = self.impurity(&right_w, right_total);
                let weighted_child =
                    (left_total / total_w) * imp_left + (right_total / total_w) * imp_right;
                let gain = parent_impurity - weighted_child;
                if gain <= 1e-12 {
                    continue;
                }

                let scaled_decrease = if self.root_weight_total > 0.0 {
                    (total_w / self.root_weight_total) * gain
                } else {
                    gain
                };
                if scaled_decrease + 1e-12 < self.config.min_impurity_decrease {
                    continue;
                }

                let better = match best {
                    None => true,
                    Some((_, _, best_gain)) => gain > best_gain + 1e-12,
                };
                if better {
                    let threshold = (v_cur + v_next) * 0.5;
                    best = Some((feat_idx, threshold, gain));
                }
            }
        }

        best
    }
}

/// Fits a CART decision tree on encoded `(x, y)` data.
pub fn build_cart_tree(
    x: &[Vec<f64>],
    y: &[usize],
    classes: &[String],
    feature_names: &[String],
    config: &DecisionTreeConfig,
) -> Result<BuiltTree, String> {
    let all_indices: Vec<usize> = (0..x.len()).collect();
    build_cart_tree_with_options(x, y, classes, feature_names, config, &all_indices, None, None)
}

/// Fits a CART decision tree on a subset/bootstrap of `sample_indices`, optionally
/// subsampling `max_features` candidate features at each split (used by Random Forest).
pub fn build_cart_tree_with_options(
    x: &[Vec<f64>],
    y: &[usize],
    classes: &[String],
    feature_names: &[String],
    config: &DecisionTreeConfig,
    sample_indices: &[usize],
    max_features: Option<usize>,
    rng: Option<&mut ImitationRng>,
) -> Result<BuiltTree, String> {
    if x.is_empty() || y.is_empty() || x.len() != y.len() || sample_indices.is_empty() {
        return Err("Training data is empty or mismatched".into());
    }
    if classes.is_empty() || feature_names.is_empty() {
        return Err("Training classes and features must be non-empty".into());
    }

    let n_classes = classes.len();
    let class_weights = compute_class_weights_for_indices(y, sample_indices, n_classes, config.class_weight);
    let root_weight_total: f64 = sample_indices.iter().map(|&idx| class_weights[y[idx]]).sum();

    let mut ctx = BuildContext {
        x,
        y,
        classes,
        feature_names,
        class_weights,
        root_weight_total,
        config,
        max_depth: config.effective_max_depth(),
        max_features,
        rng,
        next_id: 0,
        max_reached_depth: 0,
        leaf_count: 0,
        raw_importances: vec![0.0; feature_names.len()],
    };

    let root = ctx.build_node(sample_indices, 0);
    let imp_sum: f64 = ctx.raw_importances.iter().sum();
    let mut feature_importances = BTreeMap::new();
    for (name, &raw) in feature_names.iter().zip(ctx.raw_importances.iter()) {
        let norm = if imp_sum > 0.0 { round4(raw / imp_sum) } else { 0.0 };
        feature_importances.insert(name.clone(), norm);
    }

    Ok(BuiltTree {
        root,
        depth: ctx.max_reached_depth,
        node_count: ctx.next_id,
        leaf_count: ctx.leaf_count,
        feature_importances,
    })
}

impl DecisionNode {
    /// Traverses the tree for an encoded numeric vector, returning the reached leaf and visited node IDs.
    pub fn traverse(&self, encoded: &[f64]) -> (&DecisionNode, Vec<usize>) {
        let mut path = Vec::with_capacity(16);
        let mut cur = self;
        loop {
            path.push(cur.id);
            if cur.is_leaf {
                return (cur, path);
            }
            let (Some(feat_idx), Some(thresh)) = (cur.feature_index, cur.threshold) else {
                return (cur, path);
            };
            let val = encoded.get(feat_idx).copied().unwrap_or(0.0);
            let next = if val <= thresh {
                cur.left.as_deref()
            } else {
                cur.right.as_deref()
            };
            match next {
                Some(child) => cur = child,
                None => return (cur, path),
            }
        }
    }

    /// Recomputes `(max_depth, node_count, leaf_count)` after deserializing a saved tree.
    pub fn stats(&self) -> (usize, usize, usize) {
        if self.is_leaf || (self.left.is_none() && self.right.is_none()) {
            return (self.depth, 1, 1);
        }
        let (ld, ln, ll) = self.left.as_deref().map(Self::stats).unwrap_or((self.depth, 0, 0));
        let (rd, rn, rl) = self.right.as_deref().map(Self::stats).unwrap_or((self.depth, 0, 0));
        (ld.max(rd).max(self.depth), 1 + ln + rn, ll + rl)
    }

    /// Converts the node into a JSON object compatible with frontend `TreeNode`.
    pub fn to_inspect_json(&self) -> Value {
        let mut obj = Map::new();
        obj.insert("id".into(), json!(self.id));
        obj.insert("depth".into(), json!(self.depth));
        obj.insert("is_leaf".into(), json!(self.is_leaf));
        obj.insert("samples".into(), json!(self.samples));
        obj.insert("impurity".into(), json!(self.impurity));
        obj.insert("prediction".into(), json!(self.prediction));
        obj.insert("condition".into(), json!(self.condition));
        if let Some(ref f) = self.feature {
            obj.insert("feature".into(), json!(f));
        }
        if let Some(t) = self.threshold {
            obj.insert("threshold".into(), json!(t));
        }
        obj.insert("counts".into(), json!(self.counts));
        obj.insert("distribution".into(), json!(self.distribution));
        if let Some(ref left) = self.left {
            obj.insert("left".into(), left.to_inspect_json());
        }
        if let Some(ref right) = self.right {
            obj.insert("right".into(), right.to_inspect_json());
        }
        Value::Object(obj)
    }
}

fn compute_class_weights_for_indices(
    y: &[usize],
    indices: &[usize],
    n_classes: usize,
    mode: ClassWeight,
) -> Vec<f64> {
    match mode {
        ClassWeight::None => vec![1.0; n_classes],
        ClassWeight::Balanced => {
            let mut counts = vec![0usize; n_classes];
            for &idx in indices {
                counts[y[idx]] += 1;
            }
            let total = indices.len() as f64;
            let k = n_classes.max(1) as f64;
            counts
                .into_iter()
                .map(|c| if c == 0 { 1.0 } else { total / (k * c as f64) })
                .collect()
        }
    }
}

fn argmax_f64(vals: &[f64]) -> usize {
    let mut best_idx = 0;
    let mut best_v = f64::NEG_INFINITY;
    for (i, &v) in vals.iter().enumerate() {
        if v > best_v {
            best_v = v;
            best_idx = i;
        }
    }
    best_idx
}
