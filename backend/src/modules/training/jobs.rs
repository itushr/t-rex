use std::collections::HashMap;
use std::sync::{
    Arc, RwLock,
    atomic::{AtomicBool, Ordering},
};

struct TrainJobEntry {
    user_id: String,
    connection_id: Option<String>,
    cancelled: Arc<AtomicBool>,
}

/// Thread-safe registry tracking active imitation training jobs for transactional cancellation.
#[derive(Clone, Default)]
pub struct TrainJobRegistry {
    inner: Arc<RwLock<HashMap<String, TrainJobEntry>>>,
}

impl TrainJobRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn register(
        &self,
        job_id: String,
        user_id: String,
        connection_id: Option<String>,
    ) -> Arc<AtomicBool> {
        let cancelled = Arc::new(AtomicBool::new(false));
        if let Ok(mut guard) = self.inner.write() {
            guard.insert(
                job_id,
                TrainJobEntry {
                    user_id,
                    connection_id,
                    cancelled: cancelled.clone(),
                },
            );
        }
        cancelled
    }

    pub fn unregister(&self, job_id: &str) {
        if let Ok(mut guard) = self.inner.write() {
            guard.remove(job_id);
        }
    }

    /// Cancels a running job if it belongs to `user_id` or `connection_id`.
    pub fn cancel(
        &self,
        job_id: &str,
        user_id: Option<&str>,
        connection_id: Option<&str>,
    ) -> bool {
        let guard = match self.inner.read() {
            Ok(g) => g,
            Err(_) => return false,
        };
        let Some(entry) = guard.get(job_id) else {
            return false;
        };
        let authorized = user_id.is_some_and(|u| u == entry.user_id)
            || connection_id.is_some_and(|c| entry.connection_id.as_deref() == Some(c));
        if !authorized {
            return false;
        }
        entry.cancelled.store(true, Ordering::SeqCst);
        true
    }
}
