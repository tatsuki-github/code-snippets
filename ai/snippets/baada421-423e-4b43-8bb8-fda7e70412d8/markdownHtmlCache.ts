/**
 * Bounded LRU for markdown→HTML strings (frontend-memory M1).
 * Insertion order of `Map` is LRU (oldest first).
 */

export const MARKDOWN_HTML_CACHE_MAX_ENTRIES = 64;
export const MARKDOWN_HTML_CACHE_MAX_CHARS = 1_500_000;

export class BoundedMarkdownHtmlCache {
  readonly entries = new Map<string, string>();
  private totalChars = 0;

  constructor(
    private readonly maxEntries = MARKDOWN_HTML_CACHE_MAX_ENTRIES,
    private readonly maxChars = MARKDOWN_HTML_CACHE_MAX_CHARS,
  ) {}

  get size(): number {
    return this.entries.size;
  }

  get(key: string): string | undefined {
    const value = this.entries.get(key);
    if (value === undefined) return undefined;
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  set(key: string, value: string): void {
    const existing = this.entries.get(key);
    if (existing !== undefined) {
      this.totalChars -= key.length + existing.length;
      this.entries.delete(key);
    }
    this.entries.set(key, value);
    this.totalChars += key.length + value.length;
    this.evict();
  }

  clear(): void {
    this.entries.clear();
    this.totalChars = 0;
  }

  private evict(): void {
    while (this.entries.size > 1 && (this.entries.size > this.maxEntries || this.totalChars > this.maxChars)) {
      const oldest = this.entries.keys().next().value as string | undefined;
      if (oldest === undefined) return;
      const html = this.entries.get(oldest) ?? '';
      this.entries.delete(oldest);
      this.totalChars -= oldest.length + html.length;
    }
  }
}

const registries: BoundedMarkdownHtmlCache[] = [];

export function createMarkdownHtmlCache(
  maxEntries = MARKDOWN_HTML_CACHE_MAX_ENTRIES,
  maxChars = MARKDOWN_HTML_CACHE_MAX_CHARS,
): BoundedMarkdownHtmlCache {
  const cache = new BoundedMarkdownHtmlCache(maxEntries, maxChars);
  registries.push(cache);
  return cache;
}

export function clearAllMarkdownHtmlCaches(): void {
  for (const cache of registries) {
    cache.clear();
  }
}
