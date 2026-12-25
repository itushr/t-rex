use crate::{Dataset, FeatureEncoder, FeatureMap, FeatureValue, accuracy_score, entropy, gini_impurity};

#[test]
fn parses_csv_and_encodes_mixed_features() {
    let csv = "\
speed,jumping,obstacle1_type,action
7.2,false,CACTUS_SMALL,jump
8.0,true,PTERODACTYL,duck
6.5,false,none,stand
";
    let ds = Dataset::from_csv(csv, None, None).unwrap();
    assert_eq!(ds.features, vec!["speed", "jumping", "obstacle1_type"]);
    assert_eq!(ds.samples.len(), 3);

    let enc = FeatureEncoder::fit_transform(&ds).unwrap();
    assert_eq!(enc.classes, vec!["duck", "jump", "stand"]);
    assert_eq!(enc.encoder.numeric_features, vec!["speed", "jumping"]);
    assert_eq!(enc.encoder.categorical_features, vec!["obstacle1_type"]);
    assert_eq!(
        enc.encoder.encoded_features,
        vec![
            "speed",
            "jumping",
            "obstacle1_type==CACTUS_SMALL",
            "obstacle1_type==PTERODACTYL",
            "obstacle1_type==none"
        ]
    );
    assert_eq!(enc.x[0], vec![7.2, 0.0, 1.0, 0.0, 0.0]);
    assert_eq!(enc.x[1], vec![8.0, 1.0, 0.0, 1.0, 0.0]);
    assert_eq!(enc.x[2], vec![6.5, 0.0, 0.0, 0.0, 1.0]);

    let mut probe = FeatureMap::new();
    probe.insert("speed".into(), FeatureValue::Number(9.0));
    probe.insert("jumping".into(), FeatureValue::Bool(false));
    probe.insert("obstacle1_type".into(), FeatureValue::Text("PTERODACTYL".into()));
    assert_eq!(enc.encoder.encode_map(&probe), vec![9.0, 0.0, 0.0, 1.0, 0.0]);
}

#[test]
fn parses_json_matrix_and_flat_rows() {
    let matrix_json = r#"{"features":["x1","x2"],"x":[[1,2],[3,4]],"y":["jump","stand"]}"#;
    let ds1 = Dataset::from_json_str(matrix_json).unwrap();
    assert_eq!(ds1.samples.len(), 2);
    assert_eq!(ds1.samples[0].action, "jump");

    let rows_json = r#"[{"speed":7.0,"jumping":false,"action":"stand"},{"speed":9.0,"jumping":true,"action":"jump"}]"#;
    let ds2 = Dataset::from_json_str(rows_json).unwrap();
    assert_eq!(ds2.samples.len(), 2);
    assert_eq!(ds2.features, vec!["jumping", "speed"]);
}

#[test]
fn computes_impurity_and_accuracy() {
    assert!((gini_impurity(&[5.0, 5.0], 10.0) - 0.5).abs() < 1e-9);
    assert!(gini_impurity(&[10.0, 0.0], 10.0).abs() < 1e-9);
    assert!((entropy(&[5.0, 5.0], 10.0) - 1.0).abs() < 1e-9);
    assert_eq!(accuracy_score(&[0, 1, 2, 1], &[0, 1, 0, 1]), 0.75);
}
