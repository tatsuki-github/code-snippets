// 多要素認証のリカバリーコード（端末をなくしたとき用の使い捨てコード）。
// - 1 つ 60 ビット（12 文字・読み間違えやすい文字を除いた 32 文字）。総当たりできない強さなので、遅いハッシュは要らない
// - 保存するのはソルトつきの SHA-256 だけ（表示は発行時の 1 回だけ。DB が漏れてもコードは分からない）
// - 入力の揺れ（小文字・空白・ハイフン・O と 0・I / L と 1）を吸収する
// - 使ったコードは二度と使えない。残りが少なくなったら作り直しを促す。作り直すと古いコードはすべて無効
// 試行回数の制限（ログイン試行の制限）と、使ったことの本人への通知は呼び出し側で必ず行う。

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford Base32（I L O U を除く）

export type StoredCode = { salt: string; hash: string; usedAt: number | null };
export type RecoveryState = { version: 1; createdAt: number; codes: StoredCode[] };

const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

async function hashCode(salt: string, normalized: string) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${normalized}`)));
}

/** 入力を正規化する（揃えられないものは null） */
export function normalizeCode(input: string): string | null {
  const s = input.normalize('NFKC').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return s.length === 12 && [...s].every((c) => ALPHABET.includes(c)) ? s : null;
}

const format = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;

/** 新しいコードを作る。plain は画面・ダウンロードで 1 回だけ見せ、state を保存する */
export async function generateRecoveryCodes(count = 10, now = Date.now()) {
  if (!(Number.isInteger(count) && count >= 4 && count <= 20)) throw new Error('コードの数は 4〜20');
  const plain: string[] = [];
  const codes: StoredCode[] = [];
  const seen = new Set<string>();
  while (plain.length < count) {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    const code = Array.from(bytes, (b) => ALPHABET[b & 31]).join(''); // 256 は 32 の倍数なので偏りなし
    if (seen.has(code)) continue;
    seen.add(code);
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    plain.push(format(code));
    codes.push({ salt, hash: await hashCode(salt, code), usedAt: null });
  }
  return { plain, state: { version: 1, createdAt: now, codes } as RecoveryState };
}

function safeEqualHex(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export type UseResult =
  { ok: true; state: RecoveryState; remaining: number; lowWarning: boolean } | { ok: false; reason: 'format' | 'no_match' | 'already_used'; state: RecoveryState };

/**
 * コードを使う。成功したら usedAt を記録した新しい state を返す（呼び出し側で保存する。
 * 同時に 2 つの要求が来ても二重に使われないよう、保存は revision つきの更新・トランザクションで）。
 */
export async function useRecoveryCode(state: RecoveryState, input: string, now = Date.now(), lowAt = 2): Promise<UseResult> {
  const n = normalizeCode(input);
  if (!n) return { ok: false, reason: 'format', state };
  // すべてのコードと比べる（どれに当たったかで処理時間が変わらないように）
  let hit = -1;
  for (let i = 0; i < state.codes.length; i++) {
    const c = state.codes[i]!;
    if (safeEqualHex(await hashCode(c.salt, n), c.hash) && hit < 0) hit = i;
  }
  if (hit < 0) return { ok: false, reason: 'no_match', state };
  if (state.codes[hit]!.usedAt !== null) return { ok: false, reason: 'already_used', state };
  const codes = state.codes.map((c, i) => (i === hit ? { ...c, usedAt: now } : c));
  const remaining = codes.filter((c) => c.usedAt === null).length;
  return { ok: true, state: { ...state, codes }, remaining, lowWarning: remaining <= lowAt };
}

export const remainingCodes = (s: RecoveryState) => s.codes.filter((c) => c.usedAt === null).length;

/** 利用者がダウンロードする文書（サービス名・発行日・注意書きつき） */
export function recoveryCodesText(plain: string[], service: string, issuedAt: Date) {
  return [
    `${service} のリカバリーコード（${issuedAt.toISOString().slice(0, 10)} 発行）`,
    '',
    ...plain.map((c, i) => `${String(i + 1).padStart(2, ' ')}. ${c}`),
    '',
    '・認証アプリや端末を使えないときに、1 つずつ使えます（使ったコードは二度と使えません）',
    '・パスワードと別の安全な場所に保管してください',
    '・作り直すと、このコードはすべて使えなくなります',
  ].join('\n');
}
