pub mod dataset;
pub mod models;
pub mod trainer;

use std::fmt;

#[derive(Debug)]
pub enum MlError {
    Csv(String),
    Validation(String),
    UnsupportedModel(String),
    Millwright(millwright::Error),
    Onnx(String),
}

impl fmt::Display for MlError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            MlError::Csv(msg) => write!(f, "CSV error: {msg}"),
            MlError::Validation(msg) => write!(f, "{msg}"),
            MlError::UnsupportedModel(msg) => write!(f, "{msg}"),
            MlError::Millwright(err) => write!(f, "Millwright error: {err}"),
            MlError::Onnx(msg) => write!(f, "ONNX error: {msg}"),
        }
    }
}

impl std::error::Error for MlError {}

impl From<millwright::Error> for MlError {
    fn from(err: millwright::Error) -> Self {
        MlError::Millwright(err)
    }
}
