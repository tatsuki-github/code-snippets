// 出典: code-snippets MCP「和暦と西暦の相互変換」(id afd03f19-44b0-435a-b398-8c5f52ac2953 rev3) をそのまま配置。
/** 和暦 ⇔ 西暦（明治6年=1873年以降）。'YYYY-MM-DD' 文字列で扱う。 */
// base: 元年にあたる西暦年。明治は 1868 年が元年だが、太陽暦採用(1873-01-01)以降のみ対応する。
const ERAS = [
  { name: '令和', abbr: 'R', start: '2019-05-01', base: 2019 },
  { name: '平成', abbr: 'H', start: '1989-01-08', base: 1989 },
  { name: '昭和', abbr: 'S', start: '1926-12-25', base: 1926 },
  { name: '大正', abbr: 'T', start: '1912-07-30', base: 1912 },
  { name: '明治', abbr: 'M', start: '1873-01-01', base: 1868 },
] as const;

function validate(y: number, m: number, d: number): void {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) throw new RangeError('invalid date');
}
const iso = (y: number, m: number, d: number) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export type Wareki = { era: string; abbr: string; year: number; month: number; day: number; text: string };
export function toWareki(date: string): Wareki {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new RangeError('date must be YYYY-MM-DD');
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  validate(y, mo, d);
  const era = ERAS.find((e) => date >= e.start);
  if (!era) throw new RangeError('dates before 1873-01-01 are not supported');
  const year = y - era.base + 1;
  return { era: era.name, abbr: era.abbr, year, month: mo, day: d, text: `${era.name}${year === 1 ? '元' : year}年${mo}月${d}日` };
}

const ZEN = '０１２３４５６７８９';
// 全角の英数字・記号（Ｒ３．４．１ など）は NFKC で半角にそろえる
const normalize = (s: string) => s.normalize('NFKC').replace(/[０-９]/g, (c) => String(ZEN.indexOf(c))).replace(/\s/g, '');
/** "令和6年5月1日" / "R6.5.1" / "平成元年1月8日" / "H1/1/8" を 'YYYY-MM-DD' に変換する。存在しない日付・元号範囲外は例外。 */
export function fromWareki(text: string): string {
  const s = normalize(text);
  const m = /^(令和|平成|昭和|大正|明治|[RHSTM])(元|\d{1,2})(?:年|[./-])(\d{1,2})(?:月|[./-])(\d{1,2})日?$/.exec(s);
  if (!m) throw new RangeError(`unrecognized wareki: ${text}`);
  const era = ERAS.find((e) => e.name === m[1] || e.abbr === m[1])!;
  const wy = m[2] === '元' ? 1 : Number(m[2]);
  if (wy < 1) throw new RangeError('year must be >= 1');
  const [y, mo, d] = [era.base + wy - 1, Number(m[3]), Number(m[4])];
  validate(y, mo, d);
  const date = iso(y, mo, d);
  const idx = ERAS.indexOf(era);
  const next = idx > 0 ? ERAS[idx - 1] : undefined;
  if (date < era.start || (next && date >= next.start)) throw new RangeError(`${text} is outside the era range`);
  return date;
}

/**
 * 人が入力した日付の表記ゆれを 'YYYY-MM-DD' にそろえる（Excel・CSV・フォームの取り込み用）。
 * 対応: 2024-05-01 / 2024/5/1 / 2024.5.1 / 2024年5月1日 / 20240501 / 令和6年5月1日 / R6.5.1 / 全角 / 末尾の曜日「(水)」「（水）」。
 * 存在しない日付（2月30日）・曖昧な形式（5/1 のように年がない、2桁の西暦）は例外。
 */
export function parseJpDate(text: string): string {
  const s = text.normalize('NFKC').replace(/\s/g, '').replace(/[(（][日月火水木金土][)）]?$/, '').replace(/(?<=[\d日])[日月火水木金土]曜日?$/, '');
  let m = /^(\d{4})(?:年|[./-])(\d{1,2})(?:月|[./-])(\d{1,2})日?$/.exec(s) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    validate(y, mo, d);
    return iso(y, mo, d);
  }
  return fromWareki(s);
}
