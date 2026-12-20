use chrono::Utc;
use sqlx::PgPool;

use crate::utils::id::generate_guest_user_id;
use crate::utils::jwt::create_guest_token;

pub struct ResolvedSession {
    pub user_id: String,
    pub token: Option<String>,
}

/// Resolves an existing authenticated user (updating `last_active`) or creates a fresh guest user.
pub async fn resolve_or_create_guest_user(
    db: &PgPool,
    jwt_secret: &str,
    existing_user_id: Option<&str>,
) -> Result<ResolvedSession, sqlx::Error> {
    let now = Utc::now();

    if let Some(uid) = existing_user_id {
        let updated: Option<(String,)> = sqlx::query_as(
            "UPDATE users SET last_active = $1 WHERE id = $2 RETURNING id",
        )
        .bind(now)
        .bind(uid)
        .fetch_optional(db)
        .await?;

        if let Some((id,)) = updated {
            return Ok(ResolvedSession {
                user_id: id,
                token: None,
            });
        }
    }

    let new_id = generate_guest_user_id();
    sqlx::query(
        "INSERT INTO users (id, type, name, email, password, created_at, last_active) \
         VALUES ($1, 'guest', NULL, NULL, NULL, $2, $2)",
    )
    .bind(&new_id)
    .bind(now)
    .execute(db)
    .await?;

    let token = create_guest_token(jwt_secret, Some(&new_id));
    Ok(ResolvedSession {
        user_id: new_id,
        token: Some(token),
    })
}
