use decision_tree::{DecisionNode, DecisionTreeClassifier};
use dqn::agent::SerializedDqnPolicy;
use dqn::DqnStateEncoder;
use onnx_export_rs::canonical::{
    AggregationMode, ForestStructure, RecursiveNode, TreeTask, flatten_tree,
};
use onnx_export_rs::exporters::export_tree_ensemble;
use onnx_export_rs::graph_builder::{
    Dimension, FLOAT, INT64, assemble_model, int_attribute, make_node, make_typed_value_info,
    make_value_info,
};
use onnx_export_rs::proto::{GraphProto, TensorProto};
use random_forest::RandomForestClassifier;
use serde_json::Value;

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

fn export_forest_nodes_onnx(
    roots: &[DecisionNode],
    classes: &[String],
    num_features: usize,
) -> Result<Vec<u8>, String> {
    if roots.is_empty() {
        return Err("Cannot export empty tree ensemble to ONNX".into());
    }
    if classes.is_empty() {
        return Err("Tree model has no target classes".into());
    }
    if num_features == 0 {
        return Err("Tree model has no encoded features".into());
    }

    let mut flat_trees = Vec::with_capacity(roots.len());
    for root in roots {
        let rec = to_recursive_node(root, classes);
        let flat =
            flatten_tree(&rec).map_err(|e| format!("Failed to flatten tree for ONNX: {e}"))?;
        flat_trees.push(flat);
    }

    let forest = ForestStructure {
        trees: flat_trees,
        aggregation: AggregationMode::Average,
        n_targets: classes.len(),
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

        // Expose averaged leaf class probability scores as a second output for valid-action filtering & inspection.
        graph.output.push(make_value_info(
            "scores",
            &[
                Dimension::Symbolic("batch".into()),
                Dimension::Fixed(classes.len()),
            ],
        ));
    }

    onnx_export_rs::to_bytes(&proto)
        .map_err(|e| format!("Failed to serialize ONNX protobuf: {e}"))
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
    export_forest_nodes_onnx(
        std::slice::from_ref(root),
        &clf.classes,
        clf.encoder.encoded_features.len(),
    )
}

/// Exports a fitted `RandomForestClassifier` into a standard binary ONNX model (`.onnx`).
///
/// - Input `"X"`: `float32[batch, encoded_features.len()]`
/// - Output `"class_index"`: `int64[batch]` (index into `clf.classes`)
/// - Output `"scores"`: `float32[batch, clf.classes.len()]` (averaged forest probability distribution)
pub fn export_random_forest_onnx(clf: &RandomForestClassifier) -> Result<Vec<u8>, String> {
    if clf.trees.is_empty() {
        return Err("Cannot export unfitted Random Forest to ONNX".into());
    }
    export_forest_nodes_onnx(
        &clf.trees,
        &clf.classes,
        clf.encoder.encoded_features.len(),
    )
}

/// Metadata + binary ONNX bytes produced from a serialized DQN policy payload.
pub struct DqnOnnxExport {
    pub bytes: Vec<u8>,
    pub actions: Vec<String>,
    pub input_dim: usize,
    pub layer_shape: Vec<usize>,
    pub state_encoder: DqnStateEncoder,
}

fn make_f32_tensor(name: String, dims: Vec<i64>, data: Vec<f32>) -> TensorProto {
    TensorProto {
        dims,
        data_type: FLOAT,
        float_data: data,
        int32_data: Vec::new(),
        int64_data: Vec::new(),
        name,
        raw_data: Vec::new(),
    }
}

/// Converts a serialized DQN weights JSON payload (`SerializedDqnPolicy`) into a standard
/// opset-13 ONNX MLP graph:
///
/// - Input `"X"`: `float32[batch, input_dim]`
/// - Layers: `Gemm(transB=1)` -> optional `Relu` -> ... -> `"q_values"`
/// - Output `"action_index"`: `int64[batch]` (`ArgMax(axis=1, keepdims=0)`)
/// - Output `"q_values"`: `float32[batch, actions.len()]`
pub fn export_dqn_onnx(policy_json: &Value) -> Result<DqnOnnxExport, String> {
    let parsed: SerializedDqnPolicy = serde_json::from_value(policy_json.clone())
        .map_err(|e| format!("Invalid DQN weights payload: {e}"))?;

    if parsed.actions.is_empty() {
        return Err("DQN policy has empty actions".into());
    }
    if parsed.layers.is_empty() {
        return Err("DQN policy has no neural network layers".into());
    }
    let input_dim = parsed.layers[0].in_dim;
    if input_dim == 0 || input_dim != parsed.state_encoder.input_dim {
        return Err("DQN input dimension mismatch with state encoder".into());
    }
    let output_dim = parsed.layers.last().unwrap().out_dim;
    if output_dim != parsed.actions.len() {
        return Err(format!(
            "DQN output dimension {output_dim} does not match actions length {}",
            parsed.actions.len()
        ));
    }

    let mut initializers = Vec::with_capacity(parsed.layers.len() * 2);
    let mut nodes = Vec::with_capacity(parsed.layers.len() * 2 + 1);
    let mut cur_input = "X".to_string();
    let n_layers = parsed.layers.len();

    for (idx, layer) in parsed.layers.iter().enumerate() {
        if idx > 0 && parsed.layers[idx - 1].out_dim != layer.in_dim {
            return Err(format!("DQN layer {idx} in_dim does not match previous out_dim"));
        }
        let expected_w = layer.in_dim.saturating_mul(layer.out_dim);
        if layer.weights.len() != expected_w || layer.bias.len() != layer.out_dim {
            return Err(format!("DQN layer {idx} weight/bias length mismatch"));
        }
        if !layer.weights.iter().all(|v| v.is_finite()) || !layer.bias.iter().all(|v| v.is_finite()) {
            return Err(format!("DQN layer {idx} contains non-finite weights"));
        }

        let w_name = format!("W{idx}");
        let b_name = format!("B{idx}");
        initializers.push(make_f32_tensor(
            w_name.clone(),
            vec![layer.out_dim as i64, layer.in_dim as i64],
            layer.weights.clone(),
        ));
        initializers.push(make_f32_tensor(
            b_name.clone(),
            vec![layer.out_dim as i64],
            layer.bias.clone(),
        ));

        let is_last = idx + 1 == n_layers;
        let is_relu = layer.activation.eq_ignore_ascii_case("relu");

        let gemm_out = if is_last && !is_relu {
            "q_values".to_string()
        } else {
            format!("gemm_{idx}")
        };

        nodes.push(make_node(
            "Gemm",
            [cur_input, w_name, b_name],
            [gemm_out.clone()],
            vec![int_attribute("transB", 1)],
        ));

        if is_relu {
            let relu_out = if is_last {
                "q_values".to_string()
            } else {
                format!("relu_{idx}")
            };
            nodes.push(make_node("Relu", [gemm_out], [relu_out.clone()], vec![]));
            cur_input = relu_out;
        } else {
            cur_input = gemm_out;
        }
    }

    nodes.push(make_node(
        "ArgMax",
        ["q_values"],
        ["action_index"],
        vec![int_attribute("axis", 1), int_attribute("keepdims", 0)],
    ));

    let graph = GraphProto {
        node: nodes,
        name: "dqn_q_network".into(),
        initializer: initializers,
        doc_string: String::new(),
        input: vec![make_value_info(
            "X",
            &[
                Dimension::Symbolic("batch".into()),
                Dimension::Fixed(input_dim),
            ],
        )],
        output: vec![
            make_typed_value_info(
                "action_index",
                &[Dimension::Symbolic("batch".into())],
                INT64,
            ),
            make_value_info(
                "q_values",
                &[
                    Dimension::Symbolic("batch".into()),
                    Dimension::Fixed(output_dim),
                ],
            ),
        ],
        value_info: Vec::new(),
    };

    let model = assemble_model(graph, 13, 8);
    let bytes = onnx_export_rs::to_bytes(&model)
        .map_err(|e| format!("Failed to serialize DQN ONNX protobuf: {e}"))?;

    let mut layer_shape = Vec::with_capacity(parsed.layers.len() + 1);
    layer_shape.push(input_dim);
    for l in &parsed.layers {
        layer_shape.push(l.out_dim);
    }

    Ok(DqnOnnxExport {
        bytes,
        actions: parsed.actions,
        input_dim,
        layer_shape,
        state_encoder: parsed.state_encoder,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use decision_tree::DecisionTreeConfig;
    use dqn::{DqnAgent, DqnConfig};
    use immitation_shared::{Dataset, ImitationModel};
    use random_forest::RandomForestConfig;
    use rl_shared::RlAgent;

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

    #[test]
    fn exports_fitted_random_forest_to_valid_onnx_bytes() {
        let csv = "\
time_to_impact,obstacle1_type,jumping,action
0.18,CACTUS_SMALL,false,jump
0.20,CACTUS_LARGE,false,jump
0.21,PTERODACTYL,false,duck
0.85,none,false,stand
0.90,CACTUS_SMALL,false,stand
";
        let ds = Dataset::from_csv(csv, None, None).unwrap();
        let mut clf = RandomForestClassifier::new(RandomForestConfig {
            n_estimators: 7,
            seed: Some(11),
            ..Default::default()
        });
        clf.fit(&ds).unwrap();

        let bytes = export_random_forest_onnx(&clf).expect("RF ONNX export should succeed");
        assert!(bytes.len() > 128);

        let decoded: onnx_export_rs::proto::ModelProto =
            prost::Message::decode(bytes.as_slice()).expect("valid ModelProto bytes");
        let graph = decoded.graph.expect("graph present");
        assert_eq!(graph.input.len(), 1);
        assert_eq!(graph.output.len(), 2);
        assert_eq!(graph.output[0].name, "class_index");
        assert_eq!(graph.output[1].name, "scores");
    }

    #[test]
    fn exports_dqn_weights_to_valid_onnx_bytes() {
        let mut agent = DqnAgent::new(DqnConfig {
            input_dim: 16,
            hidden_units: 12,
            seed: Some(5),
            ..Default::default()
        });
        let _ = agent.select_action("0.20-|false|ground_low", &[]);
        let policy = agent.export_policy_json();

        let exported = export_dqn_onnx(&policy).expect("DQN ONNX export should succeed");
        assert_eq!(exported.input_dim, 16);
        assert_eq!(exported.layer_shape, vec![16, 12, 12, 3]);
        assert!(exported.bytes.len() > 128);

        let decoded: onnx_export_rs::proto::ModelProto =
            prost::Message::decode(exported.bytes.as_slice()).expect("valid ModelProto bytes");
        let graph = decoded.graph.expect("graph present");
        assert_eq!(graph.input.len(), 1);
        assert_eq!(graph.input[0].name, "X");
        assert_eq!(graph.output.len(), 2);
        assert_eq!(graph.output[0].name, "action_index");
        assert_eq!(graph.output[1].name, "q_values");
        assert_eq!(graph.initializer.len(), 6);
    }
}
