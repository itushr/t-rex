use axum::http::{header, HeaderMap, HeaderValue, Uri};

use crate::utils::jwt::TOKEN_TTL_SECONDS;

pub const COOKIE_NAME: &str = "trex_session";

pub fn is_secure_request(headers: &HeaderMap) -> bool {
    headers
        .get("x-forwarded-proto")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.split(',').next())
        .map(|s| s.trim().eq_ignore_ascii_case("https"))
        .unwrap_or(false)
}

pub fn extract_cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    let raw = headers.get(header::COOKIE)?.to_str().ok()?;
    for segment in raw.split(';') {
        let Some((k, v)) = segment.split_once('=') else {
            continue;
        };
        if k.trim() == name {
            let val = v.trim();
            if !val.is_empty() {
                return Some(percent_decode(val));
            }
        }
    }
    None
}

pub fn extract_auth_token(headers: &HeaderMap, uri: &Uri) -> Option<String> {
    if let Some(tok) = extract_cookie(headers, COOKIE_NAME) {
        return Some(tok);
    }

    if let Some(auth) = headers.get(header::AUTHORIZATION).and_then(|v| v.to_str().ok()) {
        let trimmed = auth.trim();
        if trimmed.len() > 7 && trimmed[..7].eq_ignore_ascii_case("bearer ") {
            let tok = trimmed[7..].trim();
            if !tok.is_empty() {
                return Some(tok.to_string());
            }
        }
    }

    if let Some(query) = uri.query() {
        for pair in query.split('&') {
            if let Some((k, v)) = pair.split_once('=') {
                if k == "token" && !v.is_empty() {
                    return Some(percent_decode(v));
                }
            }
        }
    }

    None
}

pub fn build_session_cookie(headers: &HeaderMap, token: &str) -> HeaderValue {
    let secure = is_secure_request(headers);
    let cookie = if secure {
        format!(
            "{COOKIE_NAME}={token}; Max-Age={TOKEN_TTL_SECONDS}; Path=/; HttpOnly; SameSite=None; Secure"
        )
    } else {
        format!(
            "{COOKIE_NAME}={token}; Max-Age={TOKEN_TTL_SECONDS}; Path=/; HttpOnly; SameSite=Lax"
        )
    };
    HeaderValue::from_str(&cookie).expect("valid set-cookie header")
}

pub fn build_clear_session_cookie(headers: &HeaderMap) -> HeaderValue {
    let secure = is_secure_request(headers);
    let cookie = if secure {
        format!(
            "{COOKIE_NAME}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; HttpOnly; SameSite=None; Secure"
        )
    } else {
        format!(
            "{COOKIE_NAME}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; HttpOnly; SameSite=Lax"
        )
    };
    HeaderValue::from_str(&cookie).expect("valid clear-cookie header")
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push((h << 4) | l);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8(out).unwrap_or_else(|_| input.to_string())
}

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}
