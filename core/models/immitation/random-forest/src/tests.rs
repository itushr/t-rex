use crate::{MaxFeatures, RandomForestClassifier, RandomForestConfig};
use immitation_shared::{Dataset, FeatureMap, FeatureValue, ImitationModel, ParamValue, Sample};

fn make_sample(dist: f64, speed: f64, bird: bool, action: &str) -> Sample {
    let mut features = FeatureMap::new();
    features.insert("distance".into(), FeatureValue::Number(dist));
    features.insert("speed".into(), FeatureValue::Number(speed));
    features.insert("isBird".into(), FeatureValue::Bool(bird));
    Sample {
        features,
        action: action.into(),
    }
}

fn synthetic_dataset() -> Dataset {
    let mut samples = Vec::new();
    for i in 0..30 {
        let d = (i as f64) * 0.015;
        samples.push(make_sample(d, 0.5, false, "jump"));
    }
    for i in 0..30 {
        let d = (i as f64) * 0.015;
        samples.push(make_sample(d, 0.6, true, "duck"));
    }
    for i in 0..40 {
        let d = 0.65 + (i as f64) * 0.01;
        samples.push(make_sample(d, 0.5, i % 2 == 0, "stand"));
    }
    Dataset::from_samples(
        vec!["distance".into(), "speed".into(), "isBird".into()],
        samples,
    )
}

#[test]
fn random_forest_fits_and_predicts_accurately() {
    let mut rf = RandomForestClassifier::new(RandomForestConfig {
        n_estimators: 15,
        max_depth: Some(6),
        max_features: MaxFeatures::Sqrt,
        seed: Some(7),
        ..Default::default()
    });
    let metrics = rf.fit(&synthetic_dataset()).expect("fit succeeds");
    assert!(rf.is_fitted());
    assert_eq!(rf.trees.len(), 15);
    assert!(metrics.accuracy >= 0.9, "accuracy was {}", metrics.accuracy);

    let mut q_jump = FeatureMap::new();
    q_jump.insert("distance".into(), FeatureValue::Number(0.15));
    q_jump.insert("speed".into(), FeatureValue::Number(0.5));
    q_jump.insert("isBird".into(), FeatureValue::Bool(false));
    assert_eq!(rf.predict(&q_jump, &[]), "jump");

    let mut q_duck = FeatureMap::new();
    q_duck.insert("distance".into(), FeatureValue::Number(0.15));
    q_duck.insert("speed".into(), FeatureValue::Number(0.6));
    q_duck.insert("isBird".into(), FeatureValue::Bool(true));
    assert_eq!(rf.predict(&q_duck, &[]), "duck");

    let mut q_stand = FeatureMap::new();
    q_stand.insert("distance".into(), FeatureValue::Number(0.85));
    q_stand.insert("speed".into(), FeatureValue::Number(0.5));
    q_stand.insert("isBird".into(), FeatureValue::Bool(false));
    assert_eq!(rf.predict(&q_stand, &[]), "stand");
}

#[test]
fn random_forest_params_and_roundtrip_json() {
    let mut rf = RandomForestClassifier::new(RandomForestConfig::default());
    rf.set_param("nEstimators", ParamValue::Number(9.0)).unwrap();
    rf.set_param("maxFeatures", ParamValue::Text("log2".into())).unwrap();
    rf.set_param("bootstrap", ParamValue::Bool(false)).unwrap();
    assert_eq!(rf.get_param("nEstimators"), Some(ParamValue::Number(9.0)));
    assert_eq!(rf.get_param("maxFeatures"), Some(ParamValue::Text("log2".into())));
    assert_eq!(rf.get_param("bootstrap"), Some(ParamValue::Bool(false)));

    rf.fit(&synthetic_dataset()).unwrap();
    let exported = rf.export_model_json().to_string();

    let mut restored = RandomForestClassifier::new(RandomForestConfig::default());
    restored.import_model_json(&exported).unwrap();
    assert_eq!(restored.trees.len(), 9);
    assert_eq!(restored.classes, rf.classes);
}
