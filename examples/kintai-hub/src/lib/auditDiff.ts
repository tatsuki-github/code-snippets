/** 更新前後のオブジェクト差分を監査ログ用に作る。パスワード等の機密キーは値を伏せる。 */
export type Change = { path: string; before: unknown; after: unknown };
const REDACTED = '[REDACTED]';

const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date);
const same = (a: unknown, b: unknown): boolean => {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isPlain(a) && isPlain(b)) {
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => k in b && same(a[k], b[k]));
  }
  return Object.is(a, b);
};

export function diffObjects(before: unknown, after: unknown, o: { redactKeys?: readonly string[]; ignoreKeys?: readonly string[]; maxChanges?: number } = {}): Change[] {
  const redact = new Set((o.redactKeys ?? ['password', 'passwordHash', 'token', 'secret', 'apiKey', 'accessToken', 'refreshToken']).map((k) => k.toLowerCase()));
  const ignore = new Set(o.ignoreKeys ?? ['updatedAt']);
  const out: Change[] = [];
  const max = o.maxChanges ?? 500;
  const mask = (key: string, v: unknown) => (redact.has(key.toLowerCase()) ? REDACTED : v);
  const walk = (a: unknown, b: unknown, path: string, key: string, seen: WeakSet<object>) => {
    if (out.length >= max || same(a, b)) return;
    if (isPlain(a) && isPlain(b)) {
      if (seen.has(a) || seen.has(b)) return; // 循環参照
      seen.add(a);
      seen.add(b);
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!ignore.has(k)) walk(a[k], b[k], path ? `${path}.${k}` : k, k, seen);
      return;
    }
    out.push({ path: path || '(root)', before: mask(key, a), after: mask(key, b) });
  };
  walk(before, after, '', '', new WeakSet());
  return out;
}
