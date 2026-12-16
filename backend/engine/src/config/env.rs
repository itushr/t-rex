use std::env;

pub fn port() -> u16 {
    env::var("PORT")
        .unwrap_or_else(|_| "8000".to_string())
        .parse()
        .expect("PORT must be a valid number")
}