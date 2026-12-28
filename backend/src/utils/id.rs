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

/// Generates a 24-char lexicographically sortable hex challenge ID.
pub fn generate_challenge_id() -> String {
    generate_file_id()
}
