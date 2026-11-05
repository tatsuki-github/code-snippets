use std::thread::sleep;
use std::time::Duration;

/// 再試行の設定。
#[derive(Clone, Copy, Debug)]
pub struct RetryPolicy {
    pub attempts: u32,
    pub base_delay: Duration,
    pub max_delay: Duration,
}

impl Default for RetryPolicy {
    fn default() -> Self {
        Self { attempts: 3, base_delay: Duration::from_millis(200), max_delay: Duration::from_secs(10) }
    }
}

/// `op` が `Ok` を返すまで指数バックオフで再試行する。
/// `should_retry` が false を返したエラーは即座に返す。最後の失敗時は最後のエラーを返す。
pub fn retry<T, E>(
    policy: RetryPolicy,
    mut op: impl FnMut(u32) -> Result<T, E>,
    should_retry: impl Fn(&E) -> bool,
) -> Result<T, E> {
    let attempts = policy.attempts.max(1);
    let mut attempt = 0;
    loop {
        match op(attempt) {
            Ok(v) => return Ok(v),
            Err(e) => {
                attempt += 1;
                if attempt >= attempts || !should_retry(&e) {
                    return Err(e);
                }
                let factor = 1u32.checked_shl(attempt - 1).unwrap_or(u32::MAX);
                let delay = policy.base_delay.saturating_mul(factor).min(policy.max_delay);
                sleep(delay);
            }
        }
    }
}
