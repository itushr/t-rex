pub fn make_r2_key(user_id: &str, game_id: &str, category: &str, end_key: &str) -> String {
    let clean_end = end_key.trim_start_matches('/');
    format!(
        "{}/{}/{}/{}",
        user_id.trim_matches('/'),
        game_id.trim_matches('/'),
        category.trim_matches('/'),
        clean_end
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_expected_r2_key_layout() {
        assert_eq!(
            make_r2_key("gst_abc123", "t-rex", "datasets", "ds1.csv"),
            "gst_abc123/t-rex/datasets/ds1.csv"
        );
        assert_eq!(
            make_r2_key("/gst_abc123/", "/pacman/", "/models/", "/m1.onnx"),
            "gst_abc123/pacman/models/m1.onnx"
        );
    }
}
