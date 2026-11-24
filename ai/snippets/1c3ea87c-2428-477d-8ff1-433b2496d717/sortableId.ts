/**
 * 時刻順に並ぶ ID（UUIDv7・ULID）: 主キーにすると挿入順に並び、B-tree インデックスの断片化を抑え、ID から作成時刻が分かる。
 *
 * - UUIDv7（RFC 9562）: 先頭 48 bit がミリ秒の Unix 時刻。同じミリ秒内は 12 bit のカウンタ（rand_a）を増やして単調増加にする
 * - ULID: 48 bit の時刻 + 80 bit の乱数を Crockford Base32 の 26 文字で表す。同じミリ秒内は乱数部を +1 して単調増加
 * - 時計が戻った場合（NTP の補正など）も、直前の時刻を使い続けて ID の順序を崩さない
 * - 乱数は crypto.getRandomValues（Web 標準）。decode で作成時刻を取り出せる
 * - 注意: ID から作成時刻が推測できる。作成時刻を秘匿したい公開 ID には使わない
 */

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export interface IdGeneratorOptions {
  now?: () => number;
  random?: (bytes: Uint8Array) => Uint8Array;
}

const defaultRandom = (b: Uint8Array) => crypto.getRandomValues(b);

/** UUIDv7 の生成器。同じ生成器から作った ID は文字列比較で厳密に増加する */
export function uuidv7Generator({ now = Date.now, random = defaultRandom }: IdGeneratorOptions = {}) {
  let lastMs = -1;
  let counter = 0;
  return (): string => {
    let ms = Math.max(now(), lastMs);
    if (ms === lastMs) {
      counter++;
      if (counter > 0xfff) {
        // 1 ミリ秒に 4096 個を超えたら、時刻を 1 ms 進めたものとして扱う
        ms = lastMs + 1;
        counter = 0;
      }
    } else counter = random(new Uint8Array(2))[0]! & 0x3f; // 余裕を残すため小さめの乱数から始める
    lastMs = ms;
    const b = random(new Uint8Array(16));
    b[0] = Math.floor(ms / 2 ** 40) & 0xff;
    b[1] = Math.floor(ms / 2 ** 32) & 0xff;
    b[2] = (ms >>> 24) & 0xff;
    b[3] = (ms >>> 16) & 0xff;
    b[4] = (ms >>> 8) & 0xff;
    b[5] = ms & 0xff;
    b[6] = 0x70 | ((counter >> 8) & 0x0f); // version 7
    b[7] = counter & 0xff;
    b[8] = 0x80 | (b[8]! & 0x3f); // variant 10
    const h = hex(b);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** UUIDv7 から作成時刻（ミリ秒）を取り出す。v7 でなければ null */
export function uuidv7Time(id: string): number | null {
  if (!UUID_RE.test(id)) return null;
  return parseInt(id.replace(/-/g, '').slice(0, 12), 16);
}

const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** ULID の生成器。同じミリ秒内は乱数部を +1 して単調増加にする */
export function ulidGenerator({ now = Date.now, random = defaultRandom }: IdGeneratorOptions = {}) {
  let lastMs = -1;
  let rand: number[] = []; // 80 bit を 5 bit × 16 桁で持つ
  return (): string => {
    let ms = Math.max(now(), lastMs);
    if (ms === lastMs) {
      let i = 15;
      while (i >= 0 && rand[i] === 31) rand[i--] = 0;
      if (i < 0) {
        // 乱数部があふれたら時刻を 1 ms 進める
        ms = lastMs + 1;
        rand = Array.from(random(new Uint8Array(16)), (x) => x & 31);
      } else rand[i]!++;
    } else rand = Array.from(random(new Uint8Array(16)), (x) => x & 31);
    lastMs = ms;
    if (ms > 2 ** 48 - 1) throw new RangeError('ULID time overflow');
    let time = '';
    for (let i = 9, t = ms; i >= 0; i--, t = Math.floor(t / 32)) time = B32[t % 32] + time;
    return time + rand.map((d) => B32[d]).join('');
  };
}

/** ULID から作成時刻（ミリ秒）を取り出す。形式が違えば null（Crockford の I/L/O は 1/1/0 として読む） */
export function ulidTime(id: string): number | null {
  const s = id.toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0');
  if (!/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(s)) return null;
  let t = 0;
  for (const c of s.slice(0, 10)) t = t * 32 + B32.indexOf(c);
  return t;
}

/** 既定の生成器（プロセス内で単調増加） */
export const uuidv7 = uuidv7Generator();
export const ulid = ulidGenerator();
