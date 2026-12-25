use crate::{ClassWeight, Criterion, DecisionTreeClassifier, DecisionTreeConfig};
use immitation_shared::{Dataset, FeatureMap, FeatureValue, ImitationModel, ParamValue};

fn sample_trex_csv() -> &'static str {
    "\
time_to_impact,obstacle1_type,obstacle1_y,jumping,action
0.18,CACTUS_SMALL,2.1,false,jump
0.20,CACTUS_LARGE,1.9,false,jump
0.22,CACTUS_SMALL,2.1,false,jump
0.19,PTERODACTYL,1.0,false,duck
0.21,PTERODACTYL,0.9,false,duck
0.17,PTERODACTYL,1.05,false,duck
0.80,CACTUS_SMALL,2.1,false,stand
0.95,none,-1.0,false,stand
-1.0,none,-1.0,false,stand
0.70,PTERODACTYL,1.0,false,stand
0.20,CACTUS_SMALL,2.1,true,stand
0.15,CACTUS_LARGE,1.9,true,stand
"
}

fn obs(tti: f64, obs_type: &str, obs_y: f64, jumping: bool) -> FeatureMap {
    let mut map = FeatureMap::new();
    map.insert("time_to_impact".into(), FeatureValue::Number(tti));
    map.insert("obstacle1_type".into(), FeatureValue::Text(obs_type.into()));
    map.insert("obstacle1_y".into(), FeatureValue::Number(obs_y));
    map.insert("jumping".into(), FeatureValue::Bool(jumping));
    map
}

#[test]
fn fits_trex_gameplay_dataset_and_predicts_accurately() {
    let ds = Dataset::from_csv(sample_trex_csv(), None, None).unwrap();
    let mut clf = DecisionTreeClassifier::new(DecisionTreeConfig {
        max_depth: Some(5),
        criterion: Criterion::Gini,
        ..DecisionTreeConfig::default()
    });

    let metrics = clf.fit(&ds).unwrap();
    assert!(clf.is_fitted());
    assert_eq!(metrics.samples, 12);
    assert_eq!(metrics.accuracy, 1.0);
    assert!(clf.node_count >= 5);

    assert_eq!(clf.predict(&obs(0.19, "CACTUS_SMALL", 2.1, false), &[]), "jump");
    assert_eq!(clf.predict(&obs(0.20, "PTERODACTYL", 1.0, false), &[]), "duck");
    assert_eq!(clf.predict(&obs(0.90, "none", -1.0, false), &[]), "stand");
    assert_eq!(clf.predict(&obs(0.18, "CACTUS_SMALL", 2.1, true), &[]), "stand");
}

#[test]
fn respects_valid_actions_and_tracks_decision_path() {
    let ds = Dataset::from_csv(sample_trex_csv(), None, None).unwrap();
    let mut clf = DecisionTreeClassifier::new(DecisionTreeConfig {
        criterion: Criterion::Entropy,
        class_weight: ClassWeight::Balanced,
        ..DecisionTreeConfig::default()
    });
    clf.fit(&ds).unwrap();

    let detail = clf.predict_detail(
        &obs(0.19, "CACTUS_SMALL", 2.1, false),
        &["stand".into(), "duck".into()],
    );
    assert!(detail.action == "stand" || detail.action == "duck");
    assert!(!detail.path.is_empty());
    assert_eq!(detail.path[0], 0);
}

#[test]
fn respects_max_depth_and_serialization_roundtrip() {
    let ds = Dataset::from_csv(sample_trex_csv(), None, None).unwrap();
    let mut clf = DecisionTreeClassifier::new(DecisionTreeConfig::default());
    clf.set_param("maxDepth", ParamValue::Number(2.0)).unwrap();
    clf.set_param("minSamplesLeaf", ParamValue::Number(2.0)).unwrap();
    assert_eq!(clf.get_param("maxDepth"), Some(ParamValue::Number(2.0)));

    clf.fit(&ds).unwrap();
    assert!(clf.depth <= 2);

    let inspect = clf.inspect_json();
    assert_eq!(inspect["model_type"], "decision_tree");
    assert_eq!(inspect["n_estimators"], 1);
    assert!(inspect["tree"]["id"].as_u64() == Some(0));
    assert!(inspect["trees"].as_array().map(|a| a.len()) == Some(1));

    let exported = clf.export_model_json().to_string();
    let mut loaded = DecisionTreeClassifier::new(DecisionTreeConfig::default());
    loaded.import_model_json(&exported).unwrap();

    assert!(loaded.is_fitted());
    assert_eq!(loaded.node_count, clf.node_count);
    let sample = obs(0.19, "CACTUS_SMALL", 2.1, false);
    assert_eq!(loaded.predict(&sample, &[]), clf.predict(&sample, &[]));
}

#[test]
fn numeric_matrix_and_predict_vector_fast_path() {
    let ds = Dataset::from_matrix(
        vec!["x".into(), "y".into()],
        vec![
            vec![0.1, 0.0],
            vec![0.2, 0.0],
            vec![0.8, 0.0],
            vec![0.9, 0.0],
        ],
        vec!["jump".into(), "jump".into(), "stand".into(), "stand".into()],
    )
    .unwrap();

    let mut clf = DecisionTreeClassifier::new(DecisionTreeConfig::default());
    let metrics = clf.fit(&ds).unwrap();
    assert_eq!(metrics.accuracy, 1.0);
    assert_eq!(clf.predict_vector(&[0.15, 0.0], &[]), "jump");
    assert_eq!(clf.predict_vector(&[0.85, 0.0], &[]), "stand");
}
