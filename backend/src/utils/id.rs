use chrono::Utc;
use uuid::Uuid;

/// Generates a guest user ID (`gst_<12 hex chars>`) matching the previous Node server.
pub fn generate_guest_user_id() -> String {
    let rand_hex = Uuid::new_v4().simple().to_string();
    format!("gst_{}", &rand_hex[..12])
}

/// Generates a 24-char lexicographically sortable hex file ID.
pub fn generate_file_id() -> String {
    let ms = Utc::now().timestamp_millis().max(0) as u64;
    let rand_hex = Uuid::new_v4().simple().to_string();
    format!("{:013x}{}", ms, &rand_hex[..11])
}

/// Parses creation timestamp in Unix seconds from a 24-char hex file ID.
pub fn parse_created_at(id: &str) -> Option<f64> {
    if id.len() < 13 {
        return None;
    }
    let prefix = &id[..13];
    if !prefix.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    u64::from_str_radix(prefix, 16)
        .ok()
        .map(|ms| (ms as f64) / 1000.0)
}
