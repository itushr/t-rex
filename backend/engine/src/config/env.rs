use std::env;

#[derive(Clone, Debug)]
pub struct R2Config {
    pub account_id: String,
    pub access_key_id: String,
    pub secret_access_key: String,
    pub bucket_name: String,
}

pub fn port() -> u16 {
    env::var("PORT")
        .unwrap_or_else(|_| "8000".to_string())
        .parse()
        .expect("PORT must be a valid number")
}

fn required_var(name: &str) -> Result<String, String> {
    let val = env::var(name).map_err(|_| format!("missing required env var {name}"))?;
    let trimmed = val.trim().to_string();
    if trimmed.is_empty() {
        return Err(format!("env var {name} cannot be empty"));
    }
    Ok(trimmed)
}

pub fn r2_config() -> Result<R2Config, String> {
    let bucket_name = env::var("R2_PRIVATE_BUCKET_NAME")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "trexprivate".to_string());

    Ok(R2Config {
        account_id: required_var("R2_ACCOUNT_ID")?,
        access_key_id: required_var("R2_ACCESS_KEY_ID")?,
        secret_access_key: required_var("R2_SECRET_ACCESS_KEY")?,
        bucket_name,
    })
}
