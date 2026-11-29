/** 更新前後のオブジェクト差分を監査ログ用に作る。パスワード等の機密キーは値を伏せる。 */
export type Change = { path: string; before: unknown; after: unknown };
const REDACTED = '[REDACTED]';

const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date);
// 循環参照のある同じ形のオブジェクト同士でも止まるよう、比較中の組を覚えておく（すでに比較中の組は「同じ」とみなして先へ進む）
const same = (a: unknown, b: unknown, active: WeakMap<object, WeakSet<object>> = new WeakMap()): boolean => {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  const pair = (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null) && (Array.isArray(a) || isPlain(a)) && (Array.isArray(b) || isPlain(b));
  if (!pair) return Object.is(a, b);
  const left = a as object, right = b as object;
  const seenRight = active.get(left) ?? active.set(left, new WeakSet()).get(left)!;
  if (seenRight.has(right)) return true;
  seenRight.add(right);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i], active));
  if (isPlain(a) && isPlain(b)) {
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => k in b && same(a[k], b[k], active));
  }
  return false;
};

export function diffObjects(before: unknown, after: unknown, o: { redactKeys?: readonly string[]; ignoreKeys?: readonly string[]; maxChanges?: number } = {}): Change[] {
  const redact = new Set((o.redactKeys ?? ['password', 'passwordHash', 'token', 'secret', 'apiKey', 'accessToken', 'refreshToken']).map((k) => k.toLowerCase()));
  const ignore = new Set(o.ignoreKeys ?? ['updatedAt']);
  const out: Change[] = [];
  const max = o.maxChanges ?? 500;
  // 追加・削除されたオブジェクトや配列は丸ごと記録されるので、入れ子の機密キーも伏せる
  const scrub = (v: unknown, path: WeakSet<object>): unknown => {
    if (typeof v !== 'object' || v === null || v instanceof Date) return v;
    const proto = Object.getPrototypeOf(v);
    if (!Array.isArray(v) && proto !== Object.prototype && proto !== null) return v;
    if (path.has(v)) return '[Circular]';
    path.add(v);
    const out = Array.isArray(v) ? v.map((x) => scrub(x, path)) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redact.has(k.toLowerCase()) ? REDACTED : scrub(x, path)]));
    path.delete(v);
    return out;
  };
  const mask = (key: string, v: unknown) => (redact.has(key.toLowerCase()) ? REDACTED : scrub(v, new WeakSet()));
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
