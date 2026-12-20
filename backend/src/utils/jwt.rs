use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use chrono::Utc;
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use subtle::ConstantTimeEq;

use crate::utils::id::generate_guest_user_id;

pub const TOKEN_TTL_SECONDS: i64 = 30 * 24 * 60 * 60;

type HmacSha256 = Hmac<Sha256>;

#[derive(Serialize, Deserialize)]
struct JwtHeader {
    alg: String,
    typ: Option<String>,
}

#[derive(Serialize, Deserialize)]
struct JwtPayload {
    sub: String,
    exp: i64,
}

fn sign_hs256(secret: &str, input: &str) -> Vec<u8> {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .expect("HMAC accepts keys of any size");
    mac.update(input.as_bytes());
    mac.finalize().into_bytes().to_vec()
}

pub fn create_guest_token(secret: &str, user_id: Option<&str>) -> String {
    let uid = user_id
        .map(ToOwned::to_owned)
        .unwrap_or_else(generate_guest_user_id);
    let exp = Utc::now().timestamp() + TOKEN_TTL_SECONDS;
    let header_json = r#"{"alg":"HS256","typ":"JWT"}"#;
    let payload_json =
        serde_json::to_string(&JwtPayload { sub: uid, exp }).expect("JWT payload serializes");

    let header_b64 = URL_SAFE_NO_PAD.encode(header_json.as_bytes());
    let payload_b64 = URL_SAFE_NO_PAD.encode(payload_json.as_bytes());
    let signing_input = format!("{header_b64}.{payload_b64}");
    let sig_b64 = URL_SAFE_NO_PAD.encode(sign_hs256(secret, &signing_input));
    format!("{signing_input}.{sig_b64}")
}

pub fn decode_guest_token(secret: &str, token: &str) -> Result<String, &'static str> {
    let mut parts = token.split('.');
    let (Some(header_b64), Some(payload_b64), Some(sig_b64), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return Err("Invalid or expired session token");
    };
    if header_b64.is_empty() || payload_b64.is_empty() || sig_b64.is_empty() {
        return Err("Invalid or expired session token");
    }

    let header_bytes = URL_SAFE_NO_PAD
        .decode(header_b64)
        .map_err(|_| "Invalid or expired session token")?;
    let header: JwtHeader = serde_json::from_slice(&header_bytes)
        .map_err(|_| "Invalid or expired session token")?;
    if header.alg != "HS256" {
        return Err("Invalid or expired session token");
    }

    let signing_input = format!("{header_b64}.{payload_b64}");
    let expected_sig = sign_hs256(secret, &signing_input);
    let actual_sig = URL_SAFE_NO_PAD
        .decode(sig_b64)
        .map_err(|_| "Invalid or expired session token")?;

    if actual_sig.len() != expected_sig.len() || !bool::from(actual_sig.ct_eq(&expected_sig)) {
        return Err("Invalid or expired session token");
    }

    let payload_bytes = URL_SAFE_NO_PAD
        .decode(payload_b64)
        .map_err(|_| "Invalid or expired session token")?;
    let payload: serde_json::Value = serde_json::from_slice(&payload_bytes)
        .map_err(|_| "Invalid or expired session token")?;

    let exp = payload
        .get("exp")
        .and_then(|v| v.as_f64())
        .filter(|v| v.is_finite())
        .ok_or("Invalid or expired session token")?;
    if exp <= (Utc::now().timestamp() as f64) {
        return Err("Invalid or expired session token");
    }

    let sub = payload
        .get("sub")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .ok_or("Invalid token subject")?;

    Ok(sub.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn jwt_roundtrip_and_tamper_rejection() {
        let secret = "test-secret-key-32-bytes-minimum";
        let token = create_guest_token(secret, Some("gst_abc123456789"));
        let sub = decode_guest_token(secret, &token).expect("valid token");
        assert_eq!(sub, "gst_abc123456789");
        assert!(decode_guest_token("wrong-secret", &token).is_err());
    }
}
