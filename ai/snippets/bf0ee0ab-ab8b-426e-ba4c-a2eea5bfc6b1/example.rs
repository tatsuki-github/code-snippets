#[path = "token_bucket.rs"]
mod token_bucket;

use token_bucket::TokenBucket;

fn main() {
    let mut bucket = TokenBucket::new(5.0, 2.0);
    println!("{} {} {}", bucket.try_acquire(1.0), bucket.try_acquire(1.0), bucket.try_acquire(1.0)); // true true false
}
