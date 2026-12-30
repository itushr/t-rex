use std::time::Duration;

pub const DEFAULT_CHALLENGE_PLAY_COUNT: usize = 5;
pub const DEFAULT_GAMEPLAY_TIME_LIMIT_SECS: u64 = 60;
pub const DEFAULT_TRAINING_TIME_LIMIT_SECS: u64 = 60;

#[derive(Debug, Clone, Copy)]
pub struct ChallengeExecutionLimits {
    pub play_count: usize,
    pub gameplay_time_limit: Duration,
    pub training_time_limit: Duration,
}

impl ChallengeExecutionLimits {
    /// Resolves challenge execution limits, applying module defaults when a challenge omits them.
    pub fn resolve(
        play_count: Option<i32>,
        gameplay_time_limit_secs: Option<i32>,
        training_time_limit_secs: Option<i32>,
    ) -> Self {
        let resolved_plays = play_count
            .filter(|&v| v > 0)
            .map(|v| (v as usize).min(50))
            .unwrap_or(DEFAULT_CHALLENGE_PLAY_COUNT);

        let resolved_gameplay_secs = gameplay_time_limit_secs
            .filter(|&v| v > 0)
            .map(|v| (v as u64).min(600))
            .unwrap_or(DEFAULT_GAMEPLAY_TIME_LIMIT_SECS);

        let resolved_training_secs = training_time_limit_secs
            .filter(|&v| v > 0)
            .map(|v| (v as u64).min(600))
            .unwrap_or(DEFAULT_TRAINING_TIME_LIMIT_SECS);

        Self {
            play_count: resolved_plays,
            gameplay_time_limit: Duration::from_secs(resolved_gameplay_secs),
            training_time_limit: Duration::from_secs(resolved_training_secs),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uses_defaults_when_challenge_limits_omitted() {
        let limits = ChallengeExecutionLimits::resolve(None, None, None);
        assert_eq!(limits.play_count, DEFAULT_CHALLENGE_PLAY_COUNT);
        assert_eq!(
            limits.gameplay_time_limit,
            Duration::from_secs(DEFAULT_GAMEPLAY_TIME_LIMIT_SECS)
        );
        assert_eq!(
            limits.training_time_limit,
            Duration::from_secs(DEFAULT_TRAINING_TIME_LIMIT_SECS)
        );
    }

    #[test]
    fn respects_explicit_challenge_limits() {
        let limits = ChallengeExecutionLimits::resolve(Some(3), Some(45), Some(30));
        assert_eq!(limits.play_count, 3);
        assert_eq!(limits.gameplay_time_limit, Duration::from_secs(45));
        assert_eq!(limits.training_time_limit, Duration::from_secs(30));
    }
}
