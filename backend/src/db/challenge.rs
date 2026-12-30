use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgPool;

use crate::modules::challenges::ChallengeExecutionLimits;

/// Internal stored test dataset entry (`{ key, title }`).
#[allow(dead_code)]
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredTestDataset {
    pub key: String,
    pub title: String,
}

/// Internal stored hidden evaluation dataset entry (`{ key }`).
#[allow(dead_code)]
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredDataset {
    pub key: String,
}

/// Public representation of a test dataset (omits internal R2 `key`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublicTestDataset {
    pub title: String,
}

/// Internal database row including private `datasets` and R2 keys (never returned directly in public APIs).
#[allow(dead_code)]
#[derive(Debug, Clone, Deserialize, sqlx::FromRow)]
pub struct ChallengeRow {
    pub id: String,
    pub frontend_id: i32,
    pub slug: String,
    pub title: String,
    pub game: String,
    pub difficulty: String,
    #[sqlx(rename = "type")]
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
    pub datasets: Value,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl ChallengeRow {
    pub fn execution_limits(&self) -> ChallengeExecutionLimits {
        ChallengeExecutionLimits::resolve(
            self.play_count,
            self.gameplay_time_limit,
            self.training_time_limit,
        )
    }
}

/// Intermediate DB row for public queries (never selects `datasets`).
#[derive(Debug, Clone, sqlx::FromRow)]
struct ChallengePublicRow {
    id: String,
    frontend_id: i32,
    slug: String,
    title: String,
    game: String,
    difficulty: String,
    #[sqlx(rename = "type")]
    challenge_type: String,
    problem: String,
    acceptance_ratio: f64,
    like_count: i32,
    dislike_count: i32,
    play_count: Option<i32>,
    gameplay_time_limit: Option<i32>,
    training_time_limit: Option<i32>,
    models: Value,
    solution_template: Value,
    variables: Value,
    test_datasets: Value,
}

/// Public API representation of a challenge (hides `datasets` and strips R2 `key` from `test_datasets`).
#[derive(Debug, Clone, Serialize)]
pub struct ChallengePublic {
    #[serde(rename = "_id")]
    pub id: String,
    #[serde(rename = "frontendId")]
    pub frontend_id: i32,
    pub slug: String,
    pub title: String,
    pub game: String,
    pub difficulty: String,
    #[serde(rename = "type")]
    pub challenge_type: String,
    pub problem: String,
    pub acceptance_ratio: f64,
    pub like_count: i32,
    pub dislike_count: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub play_count: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gameplay_time_limit: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub training_time_limit: Option<i32>,
    pub models: Value,
    pub solution_template: Value,
    pub variables: Value,
    pub test_datasets: Vec<PublicTestDataset>,
}

fn sanitize_test_datasets(raw: Value) -> Vec<PublicTestDataset> {
    let Some(arr) = raw.as_array() else {
        return Vec::new();
    };
    arr.iter()
        .filter_map(|item| {
            let obj = item.as_object()?;
            let title = obj
                .get("title")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            Some(PublicTestDataset { title })
        })
        .collect()
}

impl From<ChallengePublicRow> for ChallengePublic {
    fn from(row: ChallengePublicRow) -> Self {
        Self {
            id: row.id,
            frontend_id: row.frontend_id,
            slug: row.slug,
            title: row.title,
            game: row.game,
            difficulty: row.difficulty,
            challenge_type: row.challenge_type,
            problem: row.problem,
            acceptance_ratio: row.acceptance_ratio,
            like_count: row.like_count,
            dislike_count: row.dislike_count,
            play_count: row.play_count,
            gameplay_time_limit: row.gameplay_time_limit,
            training_time_limit: row.training_time_limit,
            models: row.models,
            solution_template: row.solution_template,
            variables: row.variables,
            test_datasets: sanitize_test_datasets(row.test_datasets),
        }
    }
}

/// Compact public list item for browsing challenges.
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct ChallengeSummary {
    #[sqlx(rename = "id")]
    #[serde(rename = "_id")]
    pub id: String,
    #[sqlx(rename = "frontend_id")]
    #[serde(rename = "frontendId")]
    pub frontend_id: i32,
    pub slug: String,
    pub title: String,
    pub game: String,
    pub difficulty: String,
    #[sqlx(rename = "type")]
    #[serde(rename = "type")]
    pub challenge_type: String,
    pub acceptance_ratio: f64,
    pub like_count: i32,
    pub dislike_count: i32,
}

pub struct NewChallengeParams {
    pub id: String,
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

const PUBLIC_COLUMNS: &str = "id, frontend_id, slug, title, game, difficulty, type, problem, \
    acceptance_ratio, like_count, dislike_count, play_count, gameplay_time_limit, training_time_limit, \
    models, solution_template, variables, test_datasets";

/// Inserts a new challenge keeping R2 keys empty (`test_datasets` keys = `""`, `datasets` = `[]`).
pub async fn insert_challenge(
    db: &PgPool,
    params: NewChallengeParams,
) -> Result<ChallengePublic, sqlx::Error> {
    let row = if let Some(fid) = params.frontend_id {
        let sql = format!(
            "INSERT INTO challenges ( \
                id, frontend_id, slug, title, game, difficulty, type, problem, \
                acceptance_ratio, like_count, dislike_count, play_count, gameplay_time_limit, training_time_limit, \
                models, solution_template, variables, test_datasets, datasets \
             ) VALUES ( \
                $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, '[]'::jsonb \
             ) RETURNING {PUBLIC_COLUMNS}"
        );
        sqlx::query_as::<_, ChallengePublicRow>(&sql)
            .bind(params.id)
            .bind(fid)
            .bind(params.slug)
            .bind(params.title)
            .bind(params.game)
            .bind(params.difficulty)
            .bind(params.challenge_type)
            .bind(params.problem)
            .bind(params.acceptance_ratio)
            .bind(params.like_count)
            .bind(params.dislike_count)
            .bind(params.play_count)
            .bind(params.gameplay_time_limit)
            .bind(params.training_time_limit)
            .bind(params.models)
            .bind(params.solution_template)
            .bind(params.variables)
            .bind(params.test_datasets)
            .fetch_one(db)
            .await?
    } else {
        let sql = format!(
            "INSERT INTO challenges ( \
                id, slug, title, game, difficulty, type, problem, \
                acceptance_ratio, like_count, dislike_count, play_count, gameplay_time_limit, training_time_limit, \
                models, solution_template, variables, test_datasets, datasets \
             ) VALUES ( \
                $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, '[]'::jsonb \
             ) RETURNING {PUBLIC_COLUMNS}"
        );
        sqlx::query_as::<_, ChallengePublicRow>(&sql)
            .bind(params.id)
            .bind(params.slug)
            .bind(params.title)
            .bind(params.game)
            .bind(params.difficulty)
            .bind(params.challenge_type)
            .bind(params.problem)
            .bind(params.acceptance_ratio)
            .bind(params.like_count)
            .bind(params.dislike_count)
            .bind(params.play_count)
            .bind(params.gameplay_time_limit)
            .bind(params.training_time_limit)
            .bind(params.models)
            .bind(params.solution_template)
            .bind(params.variables)
            .bind(params.test_datasets)
            .fetch_one(db)
            .await?
    };

    Ok(row.into())
}

/// Looks up a public challenge by `_id`, `slug`, or numeric `frontendId`.
pub async fn find_public_by_identifier(
    db: &PgPool,
    identifier: &str,
) -> Result<Option<ChallengePublic>, sqlx::Error> {
    let row = if let Ok(fid) = identifier.parse::<i32>() {
        if fid > 0 {
            let sql = format!(
                "SELECT {PUBLIC_COLUMNS} FROM challenges \
                 WHERE id = $1 OR slug = $1 OR frontend_id = $2 LIMIT 1"
            );
            sqlx::query_as::<_, ChallengePublicRow>(&sql)
                .bind(identifier)
                .bind(fid)
                .fetch_optional(db)
                .await?
        } else {
            let sql = format!(
                "SELECT {PUBLIC_COLUMNS} FROM challenges \
                 WHERE id = $1 OR slug = $1 LIMIT 1"
            );
            sqlx::query_as::<_, ChallengePublicRow>(&sql)
                .bind(identifier)
                .fetch_optional(db)
                .await?
        }
    } else {
        let sql = format!(
            "SELECT {PUBLIC_COLUMNS} FROM challenges \
             WHERE id = $1 OR slug = $1 LIMIT 1"
        );
        sqlx::query_as::<_, ChallengePublicRow>(&sql)
            .bind(identifier)
            .fetch_optional(db)
            .await?
    };

    Ok(row.map(Into::into))
}

/// Looks up an internal challenge row (including `test_datasets` and `datasets` R2 keys) by `_id`, `slug`, or numeric `frontendId`.
pub async fn find_internal_by_identifier(
    db: &PgPool,
    identifier: &str,
) -> Result<Option<ChallengeRow>, sqlx::Error> {
    const ALL_COLS: &str = "id, frontend_id, slug, title, game, difficulty, type, problem, \
        acceptance_ratio, like_count, dislike_count, play_count, gameplay_time_limit, training_time_limit, \
        models, solution_template, variables, test_datasets, datasets, created_at, updated_at";

    if let Ok(fid) = identifier.parse::<i32>() {
        if fid > 0 {
            let sql = format!(
                "SELECT {ALL_COLS} FROM challenges \
                 WHERE id = $1 OR slug = $1 OR frontend_id = $2 LIMIT 1"
            );
            return sqlx::query_as::<_, ChallengeRow>(&sql)
                .bind(identifier)
                .bind(fid)
                .fetch_optional(db)
                .await;
        }
    }

    let sql = format!(
        "SELECT {ALL_COLS} FROM challenges \
         WHERE id = $1 OR slug = $1 LIMIT 1"
    );
    sqlx::query_as::<_, ChallengeRow>(&sql)
        .bind(identifier)
        .fetch_optional(db)
        .await
}

/// Lists all public challenges ordered by `frontend_id ASC`.
pub async fn list_public_challenges(db: &PgPool) -> Result<Vec<ChallengeSummary>, sqlx::Error> {
    sqlx::query_as::<_, ChallengeSummary>(
        "SELECT id, frontend_id, slug, title, game, difficulty, type, \
                acceptance_ratio, like_count, dislike_count \
         FROM challenges \
         ORDER BY frontend_id ASC",
    )
    .fetch_all(db)
    .await
}
