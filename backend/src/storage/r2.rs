use std::fmt;

use chrono::Utc;
use hmac::{Hmac, Mac};
use reqwest::Method;
use sha2::{Digest, Sha256};

use crate::config::env::{r2_config, R2Config};

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug)]
pub enum R2Error {
    Config(String),
    Http(reqwest::Error),
    Status { status: u16, body: String },
}

impl fmt::Display for R2Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            R2Error::Config(msg) => write!(f, "R2 config error: {msg}"),
            R2Error::Http(err) => write!(f, "R2 request failed: {err}"),
            R2Error::Status { status, body } => write!(f, "R2 HTTP {status}: {body}"),
        }
    }
}

impl std::error::Error for R2Error {}

impl From<reqwest::Error> for R2Error {
    fn from(err: reqwest::Error) -> Self {
        R2Error::Http(err)
    }
}

#[derive(Clone)]
pub struct R2Client {
    config: R2Config,
    http: reqwest::Client,
}

impl R2Client {
    pub fn from_env() -> Result<Self, R2Error> {
        let config = r2_config().map_err(R2Error::Config)?;
        Ok(Self::from_config(config))
    }

    pub fn from_config(config: R2Config) -> Self {
        Self {
            config,
            http: reqwest::Client::new(),
        }
    }

    pub async fn get_bytes(&self, key: &str) -> Result<Vec<u8>, R2Error> {
        let res = self.signed_send(Method::GET, key, None, None).await?;
        Ok(res.bytes().await?.to_vec())
    }

    pub async fn put_bytes(
        &self,
        key: &str,
        data: Vec<u8>,
        content_type: &str,
    ) -> Result<String, R2Error> {
        let clean_key = key.trim_start_matches('/').to_string();
        self.signed_send(Method::PUT, &clean_key, Some(data), Some(content_type))
            .await?;
        Ok(clean_key)
    }

    pub async fn delete_object(&self, key: &str) -> Result<(), R2Error> {
        match self.signed_send(Method::DELETE, key, None, None).await {
            Ok(_) | Err(R2Error::Status { status: 404, .. }) => Ok(()),
            Err(err) => Err(err),
        }
    }

    /// Generates a SigV4 presigned GET URL for an object in the private R2 bucket.
    pub fn create_presigned_get_url(&self, key: &str, expires_seconds: u64) -> String {
        let ttl = expires_seconds.clamp(1, 604_800);
        let clean_key = key.trim_start_matches('/');
        let host = format!("{}.r2.cloudflarestorage.com", self.config.account_id);
        let canonical_uri = format!(
            "/{}/{}",
            encode_r2_path(&self.config.bucket_name),
            encode_r2_path(clean_key)
        );

        let now = Utc::now();
        let amz_date = now.format("%Y%m%dT%H%M%SZ").to_string();
        let date_stamp = now.format("%Y%m%d").to_string();
        let credential_scope = format!("{date_stamp}/auto/s3/aws4_request");
        let credential = format!("{}/{credential_scope}", self.config.access_key_id);
        let ttl_str = ttl.to_string();

        let query_params = [
            ("X-Amz-Algorithm", "AWS4-HMAC-SHA256"),
            ("X-Amz-Credential", credential.as_str()),
            ("X-Amz-Date", amz_date.as_str()),
            ("X-Amz-Expires", ttl_str.as_str()),
            ("X-Amz-SignedHeaders", "host"),
        ];

        let canonical_query = query_params
            .iter()
            .map(|(k, v)| format!("{}={}", encode_rfc3986_segment(k), encode_rfc3986_segment(v)))
            .collect::<Vec<_>>()
            .join("&");

        let canonical_request = format!(
            "GET\n{canonical_uri}\n{canonical_query}\nhost:{host}\n\nhost\nUNSIGNED-PAYLOAD"
        );

        let string_to_sign = format!(
            "AWS4-HMAC-SHA256\n{amz_date}\n{credential_scope}\n{}",
            sha256_hex(canonical_request.as_bytes())
        );

        let signing_key = derive_signing_key(&self.config.secret_access_key, &date_stamp);
        let signature = hex::encode(hmac_sha256(&signing_key, string_to_sign.as_bytes()));

        format!("https://{host}{canonical_uri}?{canonical_query}&X-Amz-Signature={signature}")
    }

    async fn signed_send(
        &self,
        method: Method,
        key: &str,
        body: Option<Vec<u8>>,
        content_type: Option<&str>,
    ) -> Result<reqwest::Response, R2Error> {
        let clean_key = key.trim_start_matches('/');
        let host = format!("{}.r2.cloudflarestorage.com", self.config.account_id);
        let canonical_uri = format!(
            "/{}/{}",
            encode_r2_path(&self.config.bucket_name),
            encode_r2_path(clean_key)
        );
        let url = format!("https://{host}{canonical_uri}");

        let payload = body.unwrap_or_default();
        let payload_hash = sha256_hex(&payload);

        let now = Utc::now();
        let amz_date = now.format("%Y%m%dT%H%M%SZ").to_string();
        let date_stamp = now.format("%Y%m%d").to_string();

        let mut headers_to_sign = Vec::new();
        if let Some(ct) = content_type {
            headers_to_sign.push(("content-type", ct.trim().to_string()));
        }
        headers_to_sign.push(("host", host.clone()));
        headers_to_sign.push(("x-amz-content-sha256", payload_hash.clone()));
        headers_to_sign.push(("x-amz-date", amz_date.clone()));
        headers_to_sign.sort_by(|a, b| a.0.cmp(b.0));

        let canonical_headers: String = headers_to_sign
            .iter()
            .map(|(k, v)| format!("{k}:{v}\n"))
            .collect();
        let signed_headers: String = headers_to_sign
            .iter()
            .map(|(k, _)| *k)
            .collect::<Vec<_>>()
            .join(";");

        let canonical_request = format!(
            "{}\n{}\n\n{}\n{}\n{}",
            method.as_str(),
            canonical_uri,
            canonical_headers,
            signed_headers,
            payload_hash
        );

        let credential_scope = format!("{date_stamp}/auto/s3/aws4_request");
        let string_to_sign = format!(
            "AWS4-HMAC-SHA256\n{amz_date}\n{credential_scope}\n{}",
            sha256_hex(canonical_request.as_bytes())
        );

        let signing_key = derive_signing_key(&self.config.secret_access_key, &date_stamp);
        let signature = hex::encode(hmac_sha256(&signing_key, string_to_sign.as_bytes()));

        let authorization = format!(
            "AWS4-HMAC-SHA256 Credential={}/{}, SignedHeaders={}, Signature={}",
            self.config.access_key_id, credential_scope, signed_headers, signature
        );

        let mut req = self
            .http
            .request(method, &url)
            .header("x-amz-content-sha256", &payload_hash)
            .header("x-amz-date", &amz_date)
            .header("Authorization", authorization);

        if let Some(ct) = content_type {
            req = req.header("Content-Type", ct);
        }

        if !payload.is_empty() {
            req = req.body(payload);
        }

        let res = req.send().await?;
        let status = res.status().as_u16();
        if !res.status().is_success() {
            let err_body = res.text().await.unwrap_or_default();
            return Err(R2Error::Status {
                status,
                body: err_body,
            });
        }

        Ok(res)
    }
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

fn hmac_sha256(key: &[u8], data: &[u8]) -> Vec<u8> {
    let mut mac = HmacSha256::new_from_slice(key).expect("HMAC accepts keys of any size");
    mac.update(data);
    mac.finalize().into_bytes().to_vec()
}

fn derive_signing_key(secret: &str, date_stamp: &str) -> Vec<u8> {
    let k_date = hmac_sha256(format!("AWS4{secret}").as_bytes(), date_stamp.as_bytes());
    let k_region = hmac_sha256(&k_date, b"auto");
    let k_service = hmac_sha256(&k_region, b"s3");
    hmac_sha256(&k_service, b"aws4_request")
}

fn encode_rfc3986_segment(segment: &str) -> String {
    let mut out = String::with_capacity(segment.len());
    for byte in segment.as_bytes() {
        let is_unreserved = byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~');
        if is_unreserved {
            out.push(*byte as char);
        } else {
            out.push_str(&format!("%{:02X}", byte));
        }
    }
    out
}

fn encode_r2_path(raw: &str) -> String {
    raw.trim_start_matches('/')
        .split('/')
        .filter(|s| !s.is_empty())
        .map(encode_rfc3986_segment)
        .collect::<Vec<_>>()
        .join("/")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_r2_segments_rfc3986() {
        assert_eq!(
            encode_r2_path("/gst_123/t-rex/datasets/file name+1.csv"),
            "gst_123/t-rex/datasets/file%20name%2B1.csv"
        );
    }

    #[test]
    fn sigv4_key_derivation_is_deterministic() {
        let k1 = hex::encode(derive_signing_key("secret", "20261217"));
        let k2 = hex::encode(derive_signing_key("secret", "20261217"));
        assert_eq!(k1, k2);
        assert_eq!(k1.len(), 64);
    }

    #[test]
    fn builds_presigned_get_url() {
        let client = R2Client::from_config(R2Config {
            account_id: "acct123".into(),
            access_key_id: "key123".into(),
            secret_access_key: "sec123".into(),
            bucket_name: "trexprivate".into(),
        });
        let url = client.create_presigned_get_url("gst_1/t-rex/models/m1.onnx", 300);
        assert!(url.starts_with("https://acct123.r2.cloudflarestorage.com/trexprivate/gst_1/t-rex/models/m1.onnx?"));
        assert!(url.contains("X-Amz-Algorithm=AWS4-HMAC-SHA256"));
        assert!(url.contains("X-Amz-Expires=300"));
        assert!(url.contains("&X-Amz-Signature="));
    }
}
