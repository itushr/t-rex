use decision_tree::{DecisionNode, DecisionTreeClassifier};
use onnx_export_rs::canonical::{
    AggregationMode, ForestStructure, RecursiveNode, TreeTask, flatten_tree,
};
use onnx_export_rs::exporters::export_tree_ensemble;
use onnx_export_rs::graph_builder::{Dimension, make_value_info};

fn to_recursive_node(node: &DecisionNode, classes: &[String]) -> RecursiveNode {
    if node.is_leaf {
        let probs: Vec<f64> = classes
            .iter()
            .map(|c| node.distribution.get(c).copied().unwrap_or(0.0))
            .collect();
        return RecursiveNode::Leaf(probs);
    }

    let (Some(feature), Some(threshold), Some(left), Some(right)) = (
        node.feature_index,
        node.threshold,
        node.left.as_deref(),
        node.right.as_deref(),
    ) else {
        let probs: Vec<f64> = classes
            .iter()
            .map(|c| node.distribution.get(c).copied().unwrap_or(0.0))
            .collect();
        return RecursiveNode::Leaf(probs);
    };

    RecursiveNode::Branch {
        feature,
        threshold,
        left: Box::new(to_recursive_node(left, classes)),
        right: Box::new(to_recursive_node(right, classes)),
    }
}

/// Exports a fitted `DecisionTreeClassifier` into a standard binary ONNX model (`.onnx`).
///
/// - Input `"X"`: `float32[batch, encoded_features.len()]`
/// - Output `"class_index"`: `int64[batch]` (index into `clf.classes`)
/// - Output `"scores"`: `float32[batch, clf.classes.len()]` (leaf probability distribution)
pub fn export_decision_tree_onnx(clf: &DecisionTreeClassifier) -> Result<Vec<u8>, String> {
    let root = clf
        .root
        .as_ref()
        .ok_or_else(|| "Cannot export unfitted Decision Tree to ONNX".to_string())?;
    if clf.classes.is_empty() {
        return Err("Decision Tree has no target classes".into());
    }
    let num_features = clf.encoder.encoded_features.len();
    if num_features == 0 {
        return Err("Decision Tree has no encoded features".into());
    }

    let rec = to_recursive_node(root, &clf.classes);
    let tree = flatten_tree(&rec).map_err(|e| format!("Failed to flatten tree for ONNX: {e}"))?;
    let forest = ForestStructure {
        trees: vec![tree],
        aggregation: AggregationMode::Average,
        n_targets: clf.classes.len(),
    };

    let mut proto = export_tree_ensemble(&forest, TreeTask::Classification)
        .map_err(|e| format!("Failed to build ONNX graph: {e}"))?;

    if let Some(ref mut graph) = proto.graph {
        // Ensure input dimension matches full encoded feature vector even if not all features were split on.
        if !graph.input.is_empty() {
            graph.input[0] = make_value_info(
                "X",
                &[
                    Dimension::Symbolic("batch".into()),
                    Dimension::Fixed(num_features),
                ],
            );
        }

        // Expose leaf class probability scores as a second output for valid-action filtering & inspection.
        graph.output.push(make_value_info(
            "scores",
            &[
                Dimension::Symbolic("batch".into()),
                Dimension::Fixed(clf.classes.len()),
            ],
        ));
    }

    onnx_export_rs::to_bytes(&proto)
        .map_err(|e| format!("Failed to serialize ONNX protobuf: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use decision_tree::DecisionTreeConfig;
    use immitation_shared::{Dataset, ImitationModel};

    #[test]
    fn exports_fitted_decision_tree_to_valid_onnx_bytes() {
        let csv = "\
time_to_impact,obstacle1_type,jumping,action
0.18,CACTUS_SMALL,false,jump
0.20,CACTUS_LARGE,false,jump
0.21,PTERODACTYL,false,duck
0.85,none,false,stand
0.90,CACTUS_SMALL,false,stand
";
        let ds = Dataset::from_csv(csv, None, None).unwrap();
        let mut clf = DecisionTreeClassifier::new(DecisionTreeConfig::default());
        clf.fit(&ds).unwrap();

        let bytes = export_decision_tree_onnx(&clf).expect("ONNX export should succeed");
        assert!(bytes.len() > 64);

        let decoded: onnx_export_rs::proto::ModelProto =
            prost::Message::decode(bytes.as_slice()).expect("valid ModelProto bytes");
        let graph = decoded.graph.expect("graph present");
        assert_eq!(graph.input.len(), 1);
        assert_eq!(graph.output.len(), 2);
        assert_eq!(graph.output[0].name, "class_index");
        assert_eq!(graph.output[1].name, "scores");
    }
}
