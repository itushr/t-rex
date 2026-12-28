use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgPool;

/// Internal database row for a challenge-scoped user file (includes private R2 `key`).
#[derive(Debug, Clone, Deserialize, sqlx::FromRow)]
pub struct ChallengeFileRow {
    pub id: String,
    pub challenge_id: String,
    pub user_id: String,
    pub display_name: String,
    pub game: String,
    #[sqlx(rename = "type")]
    pub file_type: String,
    pub config: Value,
    pub key: String,
    pub timestamp: DateTime<Utc>,
}

/// Public representation of a challenge-scoped user file (omits internal R2 `key`).
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct ChallengeFilePublic {
    pub id: String,
    pub challenge_id: String,
    pub user_id: String,
    pub display_name: String,
    pub game: String,
    #[sqlx(rename = "type")]
    #[serde(rename = "type")]
    pub file_type: String,
    pub config: Value,
    pub timestamp: DateTime<Utc>,
}

impl From<ChallengeFileRow> for ChallengeFilePublic {
    fn from(r: ChallengeFileRow) -> Self {
        Self {
            id: r.id,
            challenge_id: r.challenge_id,
            user_id: r.user_id,
            display_name: r.display_name,
            game: r.game,
            file_type: r.file_type,
            config: r.config,
            timestamp: r.timestamp,
        }
    }
}

pub struct NewChallengeFileParams {
    pub id: String,
    pub challenge_id: String,
    pub user_id: String,
    pub display_name: String,
    pub game: String,
    pub file_type: String,
    pub config: Value,
    pub key: String,
}

const PUBLIC_FILE_COLUMNS: &str =
    "id, challenge_id, user_id, display_name, game, type, config, timestamp";

pub async fn insert_challenge_file(
    db: &PgPool,
    params: NewChallengeFileParams,
) -> Result<ChallengeFilePublic, sqlx::Error> {
    let sql = format!(
        "INSERT INTO challenge_files (id, challenge_id, user_id, display_name, game, type, config, key) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) \
         RETURNING {PUBLIC_FILE_COLUMNS}"
    );
    sqlx::query_as::<_, ChallengeFilePublic>(&sql)
        .bind(params.id)
        .bind(params.challenge_id)
        .bind(params.user_id)
        .bind(params.display_name)
        .bind(params.game)
        .bind(params.file_type)
        .bind(params.config)
        .bind(params.key)
        .fetch_one(db)
        .await
}

pub async fn list_challenge_files(
    db: &PgPool,
    challenge_id: &str,
    user_id: &str,
    file_type: Option<&str>,
) -> Result<Vec<ChallengeFilePublic>, sqlx::Error> {
    if let Some(ft) = file_type {
        let sql = format!(
            "SELECT {PUBLIC_FILE_COLUMNS} FROM challenge_files \
             WHERE challenge_id = $1 AND user_id = $2 AND type = $3 \
             ORDER BY timestamp DESC"
        );
        sqlx::query_as::<_, ChallengeFilePublic>(&sql)
            .bind(challenge_id)
            .bind(user_id)
            .bind(ft)
            .fetch_all(db)
            .await
    } else {
        let sql = format!(
            "SELECT {PUBLIC_FILE_COLUMNS} FROM challenge_files \
             WHERE challenge_id = $1 AND user_id = $2 \
             ORDER BY timestamp DESC"
        );
        sqlx::query_as::<_, ChallengeFilePublic>(&sql)
            .bind(challenge_id)
            .bind(user_id)
            .fetch_all(db)
            .await
    }
}

pub async fn find_challenge_file_internal(
    db: &PgPool,
    challenge_id: &str,
    file_id: &str,
    user_id: &str,
) -> Result<Option<ChallengeFileRow>, sqlx::Error> {
    sqlx::query_as::<_, ChallengeFileRow>(
        "SELECT id, challenge_id, user_id, display_name, game, type, config, key, timestamp \
         FROM challenge_files \
         WHERE id = $1 AND challenge_id = $2 AND user_id = $3 \
         LIMIT 1",
    )
    .bind(file_id)
    .bind(challenge_id)
    .bind(user_id)
    .fetch_optional(db)
    .await
}

pub async fn delete_challenge_file(
    db: &PgPool,
    challenge_id: &str,
    file_id: &str,
    user_id: &str,
) -> Result<Option<ChallengeFileRow>, sqlx::Error> {
    sqlx::query_as::<_, ChallengeFileRow>(
        "DELETE FROM challenge_files \
         WHERE id = $1 AND challenge_id = $2 AND user_id = $3 \
         RETURNING id, challenge_id, user_id, display_name, game, type, config, key, timestamp",
    )
    .bind(file_id)
    .bind(challenge_id)
    .bind(user_id)
    .fetch_optional(db)
    .await
}
