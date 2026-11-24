/**
 * 漢数字・日本語の金額表記と数値の相互変換
 *
 * - parseJapaneseNumber: 「千二百三十四」「一万二千」「１２億３４５６万」「3.5万」「二〇二六」「壱萬弐阡円」「1,234万5千円」
 *   「マイナス五百」などを数値にする。単位（円・個・人 など）は末尾から取り除く。読めない文字があれば null
 * - toKanji: 1234 → 千二百三十四（"positional" なら 一二三四）。daiji: true で大字（壱・弐・参・拾。領収書・小切手の改ざん防止）
 * - toJapaneseUnits: 123456789 → 「1億2345万6789」（万・億・兆の位取りで読みやすく）。小数点以下は桁を指定して丸める
 * - 京（10^16）まで。Number で正確に扱えるのは 2^53 未満なので、それ以上は BigInt を返す parseJapaneseBigInt を使う
 */

const DIGITS: Record<string, number> = {
  〇: 0, 零: 0, 一: 1, 壱: 1, 壹: 1, 二: 2, 弐: 2, 貳: 2, 三: 3, 参: 3, 參: 3, 四: 4, 肆: 4, 五: 5, 伍: 5, 六: 6, 陸: 6, 七: 7, 漆: 7, 八: 8, 捌: 8, 九: 9, 玖: 9,
};
const SMALL: Record<string, bigint> = { 十: 10n, 拾: 10n, 什: 10n, 百: 100n, 陌: 100n, 佰: 100n, 千: 1000n, 阡: 1000n, 仟: 1000n };
const LARGE: Record<string, bigint> = { 万: 10n ** 4n, 萬: 10n ** 4n, 億: 10n ** 8n, 兆: 10n ** 12n, 京: 10n ** 16n };
const UNIT_SUFFIX = /(円|圓|個|人|件|本|枚|台|冊|回|名|社|歳|才|年|ヶ月|か月|カ月|日|時間|分|秒|点|部|株|kg|g|m|km)$/;

function prepare(input: string): { s: string; negative: boolean } | null {
  let s = input.normalize('NFKC').replace(/[\s,，、]/g, '').replace(/也$/, '').replace(/^金/, '');
  s = s.replace(/^(?:￥|¥)/, '');
  while (UNIT_SUFFIX.test(s)) s = s.replace(UNIT_SUFFIX, '');
  let negative = false;
  if (/^(?:-|−|マイナス|△|▲)/.test(s)) {
    negative = true;
    s = s.replace(/^(?:-|−|マイナス|△|▲)/, '');
  }
  return s ? { s, negative } : null;
}

/** 小数を含まない整数部分を BigInt で読む（"千二百" "1234万" "一二三四" "2千5百"） */
function parseInteger(s: string): bigint | null {
  // 漢数字だけの位取り表記（二〇二六・一二三四）
  if (s.length > 1 && [...s].every((c) => c in DIGITS)) {
    return BigInt([...s].map((c) => DIGITS[c]).join(''));
  }
  let total = 0n;
  let section = 0n; // 万・億の手前のまとまり（0〜9999）
  let num: bigint | null = null; // 直前の数字
  let lastLarge = Infinity;
  let i = 0;
  const chars = [...s];
  while (i < chars.length) {
    const c = chars[i]!;
    if (/\d/.test(c)) {
      let j = i;
      while (j < chars.length && /\d/.test(chars[j]!)) j++;
      if (num !== null) return null;
      num = BigInt(chars.slice(i, j).join(''));
      i = j;
      continue;
    }
    if (c in DIGITS) {
      if (num !== null) return null; // 「二三百」のような並びは位取り表記以外では不可
      num = BigInt(DIGITS[c]!);
    } else if (c in SMALL) {
      const unit = SMALL[c]!;
      section += (num ?? 1n) * unit;
      num = null;
    } else if (c in LARGE) {
      const unit = LARGE[c]!;
      if (Number(unit) >= lastLarge) return null; // 「一万二万」のような逆順
      const part = section + (num ?? 0n);
      if (part === 0n && section === 0n && num === null) return null; // 単位だけ
      total += part * unit;
      section = 0n;
      num = null;
      lastLarge = Number(unit);
    } else return null;
    i++;
  }
  return total + section + (num ?? 0n);
}

/** 日本語・漢数字を含む数値を BigInt で読む（小数は不可）。読めなければ null */
export function parseJapaneseBigInt(input: string): bigint | null {
  const p = prepare(input);
  if (!p || p.s.includes('.')) return null;
  const v = parseInteger(p.s);
  return v === null ? null : p.negative ? -v : v;
}

/** 日本語・漢数字を含む数値を読む（「3.5万」のような小数＋単位も可）。読めなければ null */
export function parseJapaneseNumber(input: string): number | null {
  const p = prepare(input);
  if (!p) return null;
  const dec = /^(\d+)\.(\d+)([万萬億兆])?$/.exec(p.s);
  let v: number | null;
  if (dec) v = Number(`${dec[1]}.${dec[2]}`) * (dec[3] ? Number(LARGE[dec[3]]) : 1);
  else {
    const b = parseInteger(p.s);
    v = b === null ? null : Number(b);
  }
  return v === null ? null : p.negative ? -v : v;
}

const KANJI_DIGIT = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const DAIJI_DIGIT = ['零', '壱', '弐', '参', '四', '五', '六', '七', '八', '九'];

/** 整数を漢数字にする（style: 'counting' = 千二百三十四 / 'positional' = 一二三四） */
export function toKanji(n: number | bigint, { style = 'counting', daiji = false }: { style?: 'counting' | 'positional'; daiji?: boolean } = {}): string {
  let v = BigInt(n);
  if (typeof n === 'number' && !Number.isInteger(n)) throw new RangeError('整数だけを変換できます');
  const neg = v < 0n;
  if (neg) v = -v;
  const D = daiji ? DAIJI_DIGIT : KANJI_DIGIT;
  if (style === 'positional') return (neg ? 'マイナス' : '') + [...v.toString()].map((d) => D[Number(d)]).join('');
  if (v === 0n) return D[0]!;
  if (v >= 10n ** 20n) throw new RangeError('京の位（10^20 未満）までです');
  const smallUnits = daiji ? ['', '拾', '百', '千'] : ['', '十', '百', '千'];
  const largeUnits = daiji ? ['', '萬', '億', '兆', '京'] : ['', '万', '億', '兆', '京'];
  let out = '';
  let li = 0;
  while (v > 0n) {
    const part = Number(v % 10000n);
    v /= 10000n;
    if (part) {
      let p = '';
      for (let k = 3; k >= 0; k--) {
        const d = Math.floor(part / 10 ** k) % 10;
        if (!d) continue;
        // 十・百・千の前の「一」は省く（大字は「壱拾」のように書く）
        p += (d === 1 && k > 0 && !daiji ? '' : D[d]) + smallUnits[k];
      }
      out = p + largeUnits[li] + out;
    }
    li++;
  }
  return (neg ? 'マイナス' : '') + out;
}

/** 金額などを「1億2345万6789」のように万・億・兆で区切る */
export function toJapaneseUnits(n: number, { fractionDigits = 0 }: { fractionDigits?: number } = {}): string {
  if (!Number.isFinite(n)) throw new RangeError('有限の数を渡してください');
  const neg = n < 0;
  const [int, frac] = Math.abs(n).toFixed(fractionDigits).split('.');
  let v = BigInt(int!);
  if (v === 0n) return `${neg ? '-' : ''}0${frac && Number(frac) ? `.${frac.replace(/0+$/, '')}` : ''}`;
  const units = ['', '万', '億', '兆', '京'];
  const parts: string[] = [];
  let i = 0;
  while (v > 0n) {
    const p = v % 10000n;
    if (p) parts.unshift(`${p}${units[i]}`);
    v /= 10000n;
    i++;
  }
  const f = frac && Number(frac) ? `.${frac.replace(/0+$/, '')}` : '';
  return (neg ? '-' : '') + parts.join('') + f;
}
