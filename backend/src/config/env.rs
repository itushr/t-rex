use std::env;

#[derive(Clone, Debug)]
pub struct R2Config {
    pub account_id: String,
    pub access_key_id: String,
    pub secret_access_key: String,
    pub bucket_name: String,
}

#[derive(Clone, Debug)]
pub struct AppConfig {
    pub port: u16,
    pub jwt_secret: String,
    pub cors_origins: Vec<String>,
    pub database_url: String,
}

impl AppConfig {
    pub fn from_env() -> Self {
        let port = env::var("PORT")
            .ok()
            .and_then(|v| v.trim().parse().ok())
            .unwrap_or(3002);

        let jwt_secret = env::var("JWT_SECRET")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "dino-guest-secret-key-2026-secure-32b".to_string());

        let cors_origins = env::var("CORS_ORIGIN")
            .unwrap_or_default()
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();

        let database_url = env::var("DATABASE_URL")
            .ok()
            .map(|s| s.trim().to_string())
            .unwrap_or_default();

        Self {
            port,
            jwt_secret,
            cors_origins,
            database_url,
        }
    }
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
