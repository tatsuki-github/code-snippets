/**
 * 並び順キー（フラクショナルインデックス）。ドラッグ＆ドロップで並べ替える一覧を、1 行の更新だけで保存できる。
 * 2 つの行の間に入れる新しいキーを文字列で作る（キーは辞書順で並ぶ）。連番の振り直し（全行更新）が要らない。
 * 62 進（0-9A-Za-z）の小数として扱い、末尾が '0' のキーは作らない（一意に並べるため）。外部ライブラリ不要。
 */
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const ZERO = DIGITS[0]!;
export class OrderKeyError extends Error {}

function midpoint(a: string, b: string | null): string {
  if (b !== null && a >= b) throw new OrderKeyError(`a < b でなければなりません: ${a} / ${b}`);
  if (a.endsWith(ZERO) || b?.endsWith(ZERO)) throw new OrderKeyError('末尾が 0 のキーは使えません');
  if (b !== null) {
    let n = 0;
    while ((a[n] ?? ZERO) === b[n]) n++; // 共通の先頭部分
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const da = a ? DIGITS.indexOf(a[0]!) : 0;
  const db = b !== null ? DIGITS.indexOf(b[0]!) : DIGITS.length;
  if (da < 0 || db < 0) throw new OrderKeyError('キーに使えない文字があります');
  if (db - da > 1) return DIGITS[Math.round(0.5 * (da + db))]!;
  if (b !== null && b.length > 1) return b.slice(0, 1);
  return DIGITS[da]! + midpoint(a.slice(1), null);
}

/** a と b の間のキー。a = null は先頭、b = null は末尾（両方 null なら最初の 1 件） */
export function keyBetween(a: string | null, b: string | null): string {
  for (const k of [a, b]) if (k !== null && [...k].some((c) => !DIGITS.includes(c))) throw new OrderKeyError('キーに使えない文字があります');
  if (a !== null && b !== null && a >= b) throw new OrderKeyError(`a < b でなければなりません: ${a} / ${b}`);
  return midpoint(a ?? '', b);
}
/** a と b の間に n 個（昇順）。まとめて追加・並べ替えるとき */
export function keysBetween(a: string | null, b: string | null, n: number): string[] {
  if (!Number.isInteger(n) || n < 0) throw new OrderKeyError('n は 0 以上の整数にしてください');
  if (n === 0) return [];
  if (n === 1) return [keyBetween(a, b)];
  const mid = Math.floor(n / 2);
  const c = keyBetween(a, b);
  return [...keysBetween(a, c, mid), c, ...keysBetween(c, b, n - mid - 1)];
}
/** 並べ替え後の位置（0 始まり）から、動かした行の新しいキーを作る。keys は動かす前の昇順のキー（動かす行を含む） */
export function keyForMove(keys: string[], from: number, to: number): string {
  if (from < 0 || from >= keys.length || to < 0 || to >= keys.length) throw new OrderKeyError('位置が範囲外です');
  const rest = keys.filter((_, i) => i !== from);
  return keyBetween(rest[to - 1] ?? null, rest[to] ?? null);
}
