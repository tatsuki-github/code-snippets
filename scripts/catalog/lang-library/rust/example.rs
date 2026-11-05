#[path = "retry.rs"]
mod retry;

use retry::{retry, RetryPolicy};
use std::time::Duration;

fn main() {
    let policy = RetryPolicy { attempts: 4, base_delay: Duration::from_millis(1), ..Default::default() };
    let result: Result<&str, String> = retry(
        policy,
        |n| if n < 2 { Err(format!("failed on attempt {n}")) } else { Ok("ok") },
        |_| true,
    );
    println!("{result:?}");
}
