use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgPool;

/// Internal database row including private `dataset_keys` (never returned directly in public APIs).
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
    pub models: Value,
    pub solution_template: Value,
    pub variables: Value,
    pub dataset_keys: Value,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

/// Public API representation of a challenge (omits `dataset_keys` and all storage details).
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct ChallengePublic {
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
    pub problem: String,
    pub acceptance_ratio: f64,
    pub like_count: i32,
    pub dislike_count: i32,
    pub models: Value,
    pub solution_template: Value,
    pub variables: Value,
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
    pub models: Value,
    pub solution_template: Value,
    pub variables: Value,
}

const PUBLIC_COLUMNS: &str = "id, frontend_id, slug, title, game, difficulty, type, problem, \
    acceptance_ratio, like_count, dislike_count, models, solution_template, variables";

/// Inserts a new challenge with `dataset_keys` always initialized to an empty JSON array `[]`.
pub async fn insert_challenge(
    db: &PgPool,
    params: NewChallengeParams,
) -> Result<ChallengePublic, sqlx::Error> {
    if let Some(fid) = params.frontend_id {
        let sql = format!(
            "INSERT INTO challenges ( \
                id, frontend_id, slug, title, game, difficulty, type, problem, \
                acceptance_ratio, like_count, dislike_count, models, \
                solution_template, variables, dataset_keys \
             ) VALUES ( \
                $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, '[]'::jsonb \
             ) RETURNING {PUBLIC_COLUMNS}"
        );
        sqlx::query_as::<_, ChallengePublic>(&sql)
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
            .bind(params.models)
            .bind(params.solution_template)
            .bind(params.variables)
            .fetch_one(db)
            .await
    } else {
        let sql = format!(
            "INSERT INTO challenges ( \
                id, slug, title, game, difficulty, type, problem, \
                acceptance_ratio, like_count, dislike_count, models, \
                solution_template, variables, dataset_keys \
             ) VALUES ( \
                $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, '[]'::jsonb \
             ) RETURNING {PUBLIC_COLUMNS}"
        );
        sqlx::query_as::<_, ChallengePublic>(&sql)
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
            .bind(params.models)
            .bind(params.solution_template)
            .bind(params.variables)
            .fetch_one(db)
            .await
    }
}

/// Looks up a public challenge by `_id`, `slug`, or numeric `frontendId`.
pub async fn find_public_by_identifier(
    db: &PgPool,
    identifier: &str,
) -> Result<Option<ChallengePublic>, sqlx::Error> {
    if let Ok(fid) = identifier.parse::<i32>() {
        if fid > 0 {
            let sql = format!(
                "SELECT {PUBLIC_COLUMNS} FROM challenges \
                 WHERE id = $1 OR slug = $1 OR frontend_id = $2 LIMIT 1"
            );
            return sqlx::query_as::<_, ChallengePublic>(&sql)
                .bind(identifier)
                .bind(fid)
                .fetch_optional(db)
                .await;
        }
    }

    let sql = format!(
        "SELECT {PUBLIC_COLUMNS} FROM challenges \
         WHERE id = $1 OR slug = $1 LIMIT 1"
    );
    sqlx::query_as::<_, ChallengePublic>(&sql)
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
