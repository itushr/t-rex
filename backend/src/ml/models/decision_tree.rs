use std::sync::Arc;

use millwright::backends::smartcore::as_dense;
use millwright::prelude::{Dataset, Estimator, Frame, ParamValue, Predictor};
use millwright::{Error as MwError, Result as MwResult};
use onnx_export_rs::adapters::smartcore_compat::decision_tree_classifier;
use onnx_export_rs::canonical::TreeTask;
use onnx_export_rs::exporters::export_tree_ensemble;
use smartcore::linalg::basic::matrix::DenseMatrix;
use smartcore::tree::decision_tree_classifier::{
    DecisionTreeClassifier, DecisionTreeClassifierParameters, SplitCriterion,
};

use crate::ml::dataset::PreparedDataset;
use crate::ml::trainer::{
    classification_accuracy, encode_onnx_proto, ModelTrainer, TrainHyperparams, TrainedArtifact,
};
use crate::ml::MlError;

type ScDecisionTree = DecisionTreeClassifier<f64, i64, DenseMatrix<f64>, Vec<i64>>;

fn int_labels(dataset: &Dataset) -> MwResult<Vec<i64>> {
    dataset
        .target()
        .iter()
        .map(|&value| {
            if value.is_finite()
                && value.fract() == 0.0
                && value >= i64::MIN as f64
                && value <= i64::MAX as f64
            {
                Ok(value as i64)
            } else {
                Err(MwError::Shape(format!(
                    "classifier targets must be finite integer labels; got {value}"
                )))
            }
        })
        .collect()
}

/// Millwright-compatible Decision Tree Classifier backed by SmartCore.
#[derive(Clone)]
pub struct DecisionTree {
    max_depth: Option<u16>,
    min_samples_leaf: usize,
    min_samples_split: usize,
    criterion: SplitCriterion,
    model: Option<Arc<ScDecisionTree>>,
}

impl DecisionTree {
    pub fn new() -> Self {
        Self {
            max_depth: Some(12),
            min_samples_leaf: 5,
            min_samples_split: 2,
            criterion: SplitCriterion::Gini,
            model: None,
        }
    }

    pub fn max_depth(mut self, depth: u16) -> Self {
        self.max_depth = Some(depth);
        self
    }

    pub fn min_samples_leaf(mut self, min_leaf: usize) -> Self {
        self.min_samples_leaf = min_leaf.max(1);
        self
    }

    pub fn min_samples_split(mut self, min_split: usize) -> Self {
        self.min_samples_split = min_split.max(2);
        self
    }

    /// Exports the fitted Decision Tree to an ONNX binary without intermediate pickle files.
    pub fn to_onnx_bytes(&self, feature_count: usize) -> Result<Vec<u8>, MlError> {
        let model = self
            .model
            .as_ref()
            .ok_or_else(|| MlError::from(MwError::NotFitted("DecisionTree::to_onnx_bytes".into())))?;

        let (forest, _labels) = decision_tree_classifier(&**model)
            .map_err(|e| MlError::Onnx(format!("DecisionTree ONNX adapter failed: {e}")))?;

        let mut proto = export_tree_ensemble(&forest, TreeTask::Classification)
            .map_err(|e| MlError::Onnx(format!("DecisionTree ONNX export failed: {e}")))?;

        encode_onnx_proto(&mut proto, feature_count)
    }
}

impl Default for DecisionTree {
    fn default() -> Self {
        Self::new()
    }
}

impl Estimator for DecisionTree {
    fn name(&self) -> &'static str {
        "DecisionTree"
    }

    fn fit(&mut self, dataset: &Dataset) -> MwResult<()> {
        let x = as_dense(dataset.features())?;
        let y = int_labels(dataset)?;

        let mut params = DecisionTreeClassifierParameters::default()
            .with_criterion(self.criterion.clone())
            .with_min_samples_leaf(self.min_samples_leaf)
            .with_min_samples_split(self.min_samples_split);

        if let Some(depth) = self.max_depth {
            params = params.with_max_depth(depth);
        }

        let fitted = DecisionTreeClassifier::fit(&x, &y, params)
            .map_err(|e| MwError::Backend(format!("DecisionTree fit failed: {e}")))?;
        self.model = Some(Arc::new(fitted));
        Ok(())
    }

    fn set_param(&mut self, name: &str, value: ParamValue) -> MwResult<()> {
        match name {
            "max_depth" => self.max_depth = Some(value.as_i64()?.max(1) as u16),
            "min_samples_leaf" => self.min_samples_leaf = value.as_i64()?.max(1) as usize,
            "min_samples_split" => self.min_samples_split = value.as_i64()?.max(2) as usize,
            other => {
                return Err(MwError::Param(format!(
                    "DecisionTree has no parameter '{other}'"
                )))
            }
        }
        Ok(())
    }
}

impl Predictor for DecisionTree {
    fn predict(&self, frame: &Frame) -> MwResult<Vec<f64>> {
        let model = self
            .model
            .as_ref()
            .ok_or_else(|| MwError::NotFitted("DecisionTree::predict".into()))?;
        let x = as_dense(frame)?;
        let y = model
            .predict(&x)
            .map_err(|e| MwError::Backend(format!("DecisionTree predict failed: {e}")))?;
        Ok(y.into_iter().map(|c| c as f64).collect())
    }
}

pub struct DecisionTreeTrainer;

impl ModelTrainer for DecisionTreeTrainer {
    fn model_type(&self) -> &'static str {
        "decision_tree"
    }

    fn train(
        &self,
        prepared: &PreparedDataset,
        params: &TrainHyperparams,
    ) -> Result<TrainedArtifact, MlError> {
        if prepared.actions.len() < 2 {
            return Err(MlError::Validation(format!(
                "Dataset has only {} action ({:?}). At least 2 distinct actions are needed.",
                prepared.actions.len(),
                prepared.actions
            )));
        }

        let default_leaf = if prepared.samples_count < 20 {
            1
        } else {
            5
        };

        let mut estimator = DecisionTree::new()
            .max_depth(params.max_depth.unwrap_or(12))
            .min_samples_leaf(params.min_samples_leaf.unwrap_or(default_leaf))
            .min_samples_split(params.min_samples_split.unwrap_or(2));

        estimator.fit(&prepared.dataset)?;
        let preds = estimator.predict(prepared.dataset.features())?;
        let accuracy = classification_accuracy(prepared.dataset.target(), &preds);
        let onnx_bytes = estimator.to_onnx_bytes(prepared.features.len())?;

        Ok(TrainedArtifact {
            model_type: self.model_type().to_string(),
            onnx_bytes,
            accuracy,
            samples: prepared.samples_count,
            features: prepared.features.clone(),
            numeric_features: prepared.numeric_features.clone(),
            categorical_features: prepared.categorical_features.clone(),
            categories: prepared.categories.clone(),
            actions: prepared.actions.clone(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ml::dataset::prepare_dataset_from_csv;

    #[test]
    fn decision_tree_trains_and_exports_valid_onnx_bytes() {
        let csv = concat!(
            "speed,dist,unused_trailing,action\n",
            "6.0,120.0,1.0,none\n",
            "6.2,110.0,2.0,none\n",
            "6.4,25.0,3.0,jump\n",
            "6.6,20.0,4.0,jump\n",
            "6.8,130.0,5.0,none\n",
            "7.0,18.0,6.0,jump\n",
        );

        let prepared = prepare_dataset_from_csv(csv.as_bytes()).unwrap();
        let trainer = DecisionTreeTrainer;
        let artifact = trainer.train(&prepared, &TrainHyperparams::default()).unwrap();

        assert_eq!(artifact.model_type, "decision_tree");
        assert!(artifact.accuracy >= 99.0);
        assert!(!artifact.onnx_bytes.is_empty());
        assert_eq!(artifact.actions, vec!["jump", "none"]);

        use prost::Message;
        let proto = onnx_export_rs::proto::ModelProto::decode(&artifact.onnx_bytes[..]).unwrap();
        let graph = proto.graph.unwrap();
        let tensor_type = graph.input[0]
            .r#type
            .as_ref()
            .unwrap()
            .tensor_type
            .as_ref()
            .unwrap();
        let shape = &tensor_type.shape.as_ref().unwrap().dim;
        assert_eq!(shape.len(), 2);
        if let onnx_export_rs::proto::tensor_shape_proto::dimension::Value::DimValue(dim) =
            shape[1].value.as_ref().unwrap()
        {
            assert_eq!(*dim, 3);
        } else {
            panic!("Expected fixed feature dimension");
        }
    }

    #[test]
    fn decision_tree_rejects_single_class_with_validation_error() {
        let csv = concat!(
            "speed,dist,action\n",
            "6.0,120.0,none\n",
            "6.2,110.0,none\n",
            "6.4,100.0,none\n",
            "6.6,90.0,none\n",
        );

        let prepared = prepare_dataset_from_csv(csv.as_bytes()).unwrap();
        let trainer = DecisionTreeTrainer;
        let err = trainer
            .train(&prepared, &TrainHyperparams::default())
            .unwrap_err();
        assert!(matches!(err, MlError::Validation(_)));
    }
}
