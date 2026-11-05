#[path = "lru_cache.rs"]
mod lru_cache;

use lru_cache::LruCache;

fn main() {
    let mut cache = LruCache::new(2);
    cache.put("a", 1);
    cache.put("b", 2);
    cache.get(&"a"); // "a" を最近使用済みにする
    cache.put("c", 3); // "b" が追い出される
    assert!(cache.get(&"b").is_none());
    assert_eq!(cache.get(&"a"), Some(&1));
    println!("len = {}", cache.len());
}
