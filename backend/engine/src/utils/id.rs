use chrono::Utc;
use uuid::Uuid;

/// Generates a 24-char lexicographically sortable hex file ID matching backend/server.
pub fn generate_file_id() -> String {
    let ms = Utc::now().timestamp_millis().max(0) as u64;
    let rand_hex = Uuid::new_v4().simple().to_string();
    format!("{:013x}{}", ms, &rand_hex[..11])
}
