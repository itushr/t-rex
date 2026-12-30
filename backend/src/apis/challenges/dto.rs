use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

const VALID_DIFFICULTIES: &[&str] = &["easy", "medium", "hard"];
const VALID_TYPES: &[&str] = &["immitation", "reinforcement"];
const VALID_TAB_STATUSES: &[&str] = &["open", "test_only", "read_only", "hidden"];
const IMMITATION_TABS: &[&str] = &["features", "actions", "parameters", "game_config"];
const REINFORCEMENT_TABS: &[&str] = &["states", "rewards", "actions", "game_config", "parameters"];

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct SolutionOptionDto {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub key: Option<String>,
    pub title: String,
    #[serde(default)]
    pub desc: String,
    #[serde(default = "default_true")]
    pub show: bool,
    #[serde(default)]
    pub lock: bool,
    #[serde(default, alias = "allowed")]
    pub allowed_values: Vec<Value>,
    #[serde(default)]
    pub default: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub range: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub step: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub integer: Option<bool>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct SolutionTemplateTabDto {
    #[serde(rename = "type")]
    pub tab_type: String,
    pub status: String,
    #[serde(default)]
    pub options: Vec<SolutionOptionDto>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TestDatasetInputDto {
    #[serde(default)]
    pub title: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateChallengeRequest {
    #[serde(rename = "frontendId", alias = "frontend_id")]
    pub frontend_id: Option<i32>,
    pub slug: Option<String>,
    pub title: String,
    pub game: Option<String>,
    pub difficulty: String,
    #[serde(rename = "type")]
    pub challenge_type: String,
    #[serde(default)]
    pub problem: String,
    #[serde(default)]
    pub acceptance_ratio: f64,
    #[serde(default)]
    pub like_count: i32,
    #[serde(default)]
    pub dislike_count: i32,
    pub play_count: Option<i32>,
    pub gameplay_time_limit: Option<i32>,
    pub training_time_limit: Option<i32>,
    #[serde(default)]
    pub models: Vec<String>,
    #[serde(default)]
    pub solution_template: Vec<SolutionTemplateTabDto>,
    pub variables: Option<Value>,
    #[serde(default)]
    pub test_datasets: Vec<TestDatasetInputDto>,
}

pub struct ValidatedCreateChallenge {
    pub frontend_id: Option<i32>,
    pub slug: String,
    pub title: String,
    pub game: String,
    pub difficulty: String,
    pub challenge_type: String,
    pub problem: String,
    pub acceptance_ratio: f64,
    pub like_count: i32,
    pub dislike_count: i32,
    pub play_count: Option<i32>,
    pub gameplay_time_limit: Option<i32>,
    pub training_time_limit: Option<i32>,
    pub models: Value,
    pub solution_template: Value,
    pub variables: Value,
    pub test_datasets: Value,
}

fn slugify(input: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = false;
    for ch in input.trim().chars() {
        let lower = ch.to_ascii_lowercase();
        if lower.is_ascii_alphanumeric() {
            out.push(lower);
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }
    out.trim_end_matches('-').to_string()
}

fn is_valid_slug(slug: &str) -> bool {
    !slug.is_empty()
        && slug.len() <= 128
        && slug
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
        && !slug.starts_with('-')
        && !slug.ends_with('-')
}

impl CreateChallengeRequest {
    pub fn validate(self) -> Result<ValidatedCreateChallenge, String> {
        let title = self.title.trim().to_string();
        if title.is_empty() || title.len() > 256 {
            return Err("title is required and must be at most 256 characters".to_string());
        }

        if let Some(fid) = self.frontend_id {
            if fid <= 0 {
                return Err("frontendId must be a positive integer".to_string());
            }
        }

        let slug = match self.slug {
            Some(s) if !s.trim().is_empty() => s.trim().to_ascii_lowercase(),
            _ => slugify(&title),
        };
        if !is_valid_slug(&slug) {
            return Err(
                "slug must contain only lowercase letters, digits, and hyphens (max 128 chars)"
                    .to_string(),
            );
        }

        let game = self
            .game
            .map(|g| g.trim().to_ascii_lowercase())
            .filter(|g| !g.is_empty())
            .unwrap_or_else(|| "t-rex".to_string());
        if game.len() > 64 {
            return Err("game must be at most 64 characters".to_string());
        }

        let difficulty = self.difficulty.trim().to_ascii_lowercase();
        if !VALID_DIFFICULTIES.contains(&difficulty.as_str()) {
            return Err("difficulty must be one of: easy, medium, hard".to_string());
        }

        let challenge_type = self.challenge_type.trim().to_ascii_lowercase();
        if !VALID_TYPES.contains(&challenge_type.as_str()) {
            return Err("type must be one of: immitation, reinforcement".to_string());
        }

        if !self.acceptance_ratio.is_finite()
            || self.acceptance_ratio < 0.0
            || self.acceptance_ratio > 100.0
        {
            return Err("acceptance_ratio must be between 0 and 100".to_string());
        }

        if self.like_count < 0 || self.dislike_count < 0 {
            return Err("like_count and dislike_count must be non-negative".to_string());
        }

        if let Some(pc) = self.play_count {
            if pc <= 0 {
                return Err("play_count must be a positive integer".to_string());
            }
        }
        if let Some(gt) = self.gameplay_time_limit {
            if gt <= 0 {
                return Err("gameplay_time_limit must be a positive integer (seconds)".to_string());
            }
        }
        if let Some(tt) = self.training_time_limit {
            if tt <= 0 {
                return Err("training_time_limit must be a positive integer (seconds)".to_string());
            }
        }

        let allowed_tabs = if challenge_type == "immitation" {
            IMMITATION_TABS
        } else {
            REINFORCEMENT_TABS
        };

        let mut normalized_tabs = Vec::with_capacity(self.solution_template.len());
        for mut tab in self.solution_template {
            tab.tab_type = tab.tab_type.trim().to_ascii_lowercase();
            tab.status = tab.status.trim().to_ascii_lowercase();

            if !allowed_tabs.contains(&tab.tab_type.as_str()) {
                return Err(format!(
                    "invalid solution_template tab '{}' for type '{}'",
                    tab.tab_type, challenge_type
                ));
            }
            if !VALID_TAB_STATUSES.contains(&tab.status.as_str()) {
                return Err(format!(
                    "invalid tab status '{}' (expected open, test_only, read_only, or hidden)",
                    tab.status
                ));
            }

            for opt in &mut tab.options {
                opt.title = opt.title.trim().to_string();
                if opt.title.is_empty() {
                    return Err(format!(
                        "option title cannot be empty in '{}' tab",
                        tab.tab_type
                    ));
                }
            }

            normalized_tabs.push(tab);
        }

        let variables = match self.variables {
            Some(v) if v.is_object() => v,
            Some(_) => return Err("variables must be a JSON object".to_string()),
            None => json!({}),
        };

        let models: Vec<String> = self
            .models
            .into_iter()
            .map(|m| m.trim().to_string())
            .filter(|m| !m.is_empty())
            .collect();

        let solution_template = serde_json::to_value(normalized_tabs)
            .map_err(|e| format!("failed to serialize solution_template: {e}"))?;

        // Always keep R2 keys empty on creation
        let test_datasets = Value::Array(
            self.test_datasets
                .into_iter()
                .map(|td| {
                    json!({
                        "key": "",
                        "title": td.title.trim(),
                    })
                })
                .collect(),
        );

        Ok(ValidatedCreateChallenge {
            frontend_id: self.frontend_id,
            slug,
            title,
            game,
            difficulty,
            challenge_type,
            problem: self.problem,
            acceptance_ratio: self.acceptance_ratio,
            like_count: self.like_count,
            dislike_count: self.dislike_count,
            play_count: self.play_count,
            gameplay_time_limit: self.gameplay_time_limit,
            training_time_limit: self.training_time_limit,
            models: Value::Array(models.into_iter().map(Value::String).collect()),
            solution_template,
            variables,
            test_datasets,
        })
    }
}
