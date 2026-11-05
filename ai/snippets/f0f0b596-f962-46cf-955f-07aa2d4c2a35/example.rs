#[path = "slugify.rs"]
mod slugify;

fn main() {
    assert_eq!(slugify::slugify("Hello, World!"), "hello-world");
    assert_eq!(slugify::slugify("  Rust 入門 -- 2026 "), "rust-入門-2026");
    println!("{}", slugify::slugify("Hello, World!"));
}
