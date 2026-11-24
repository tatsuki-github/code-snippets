/**
 * 全銀フォーマット（総合振込・給与振込）のファイル作成と読み取り
 *
 * - 1 レコード 120 バイト。ヘッダー（1）・データ（2）・トレーラー（8）・エンド（9）。文字は半角英数大文字・半角カナ・一部の記号（JIS X 0201）
 * - 受取人名・依頼人名は toZenginKana で全角カナ・ひらがな・小文字・小さいカナ・長音を、銀行が受け付ける半角カナに直す
 *   （小さいカナ ｧｨｩｪｫｬｭｮｯ は大きいカナに、「ー」は「-」に）。使えない文字が残ればエラー
 * - トレーラーの件数・合計金額は自動で計算し、読み取り時は突き合わせる
 * - 種別コード: 21 = 総合振込、11 = 給与振込、12 = 賞与振込。預金種目: 1 = 普通、2 = 当座、4 = 貯蓄、9 = その他
 * - バイト列（Shift_JIS の 1 バイト文字）に変換して銀行へ渡す。改行（CRLF）の有無・EOF の要否は銀行の仕様に合わせる
 */

import { encodeSjisSingleByte, formatRecord, parseFile, recordWidth, type Layout } from './fixedWidth';

export const HEADER: Layout = [
  { name: 'kind', width: 1, value: '1' },
  { name: 'typeCode', width: 2, type: 'number' },
  { name: 'codeDivision', width: 1, value: '0' },
  { name: 'requesterCode', width: 10, type: 'number' },
  { name: 'requesterName', width: 40 },
  { name: 'transferDate', width: 4, type: 'number' },
  { name: 'bankCode', width: 4, type: 'number' },
  { name: 'bankName', width: 15 },
  { name: 'branchCode', width: 3, type: 'number' },
  { name: 'branchName', width: 15 },
  { name: 'accountType', width: 1, type: 'number' },
  { name: 'accountNumber', width: 7, type: 'number' },
  { name: 'dummy', width: 17 },
];

export const DATA: Layout = [
  { name: 'kind', width: 1, value: '2' },
  { name: 'bankCode', width: 4, type: 'number' },
  { name: 'bankName', width: 15 },
  { name: 'branchCode', width: 3, type: 'number' },
  { name: 'branchName', width: 15 },
  { name: 'clearingHouse', width: 4 },
  { name: 'accountType', width: 1, type: 'number' },
  { name: 'accountNumber', width: 7, type: 'number' },
  { name: 'payeeName', width: 30 },
  { name: 'amount', width: 10, type: 'number' },
  { name: 'newCode', width: 1, type: 'number' },
  { name: 'customerCode1', width: 10 },
  { name: 'customerCode2', width: 10 },
  { name: 'transferType', width: 1 },
  { name: 'identification', width: 1 },
  { name: 'dummy', width: 7 },
];

export const TRAILER: Layout = [
  { name: 'kind', width: 1, value: '8' },
  { name: 'count', width: 6, type: 'number' },
  { name: 'total', width: 12, type: 'number' },
  { name: 'dummy', width: 101 },
];

export const END: Layout = [{ name: 'kind', width: 1, value: '9' }, { name: 'dummy', width: 119 }];

// 全角カナ → 半角カナの表を Unicode の互換分解（NFKC）から作る（手書きの表の誤りを避ける）。濁点・半濁点つきは 2 文字になる
const HALF: Record<string, string> = { ヰ: 'ｲ', ヱ: 'ｴ', ヮ: 'ﾜ' };
for (let c = 0xff66; c <= 0xff9d; c++) {
  const h = String.fromCharCode(c);
  HALF[h.normalize('NFKC')] = h;
  for (const mark of ['ﾞ', 'ﾟ']) {
    const full = (h + mark).normalize('NFKC');
    if (full.length === 1) HALF[full] = h + mark;
  }
}
const SMALL_HALF: Record<string, string> = { ｧ: 'ｱ', ｨ: 'ｲ', ｩ: 'ｳ', ｪ: 'ｴ', ｫ: 'ｵ', ｬ: 'ﾔ', ｭ: 'ﾕ', ｮ: 'ﾖ', ｯ: 'ﾂ' };
const ALLOWED = /^[0-9A-Z ｦ-ﾟ().,\-/\\｢｣]*$/;

/** 名義を全銀で使える半角カナ・英数字にする。使えない文字（漢字など）が残ればエラー */
export function toZenginKana(input: string): string {
  let s = input.normalize('NFKC'); // 全角英数・記号を半角に（半角カナは全角カナになる）
  s = s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60)); // ひらがな → カタカナ
  s = s.toUpperCase().replace(/[ー－‐−―]/g, '-').replace(/[　\s]+/g, ' ').replace(/[・]/g, ' ').replace(/「/g, '｢').replace(/」/g, '｣').replace(/[、]/g, ',').replace(/[。]/g, '.');
  s = [...s].map((c) => HALF[c] ?? c).join('');
  s = [...s].map((c) => SMALL_HALF[c] ?? c).join('').trim();
  const bad = [...s].filter((c) => !ALLOWED.test(c));
  if (bad.length) throw new RangeError(`全銀で使えない文字があります: ${[...new Set(bad)].join('')}（"${input}"）`);
  return s;
}

export interface ZenginHeader {
  typeCode?: 21 | 11 | 12;
  requesterCode: string | number;
  requesterName: string;
  /** 振込指定日 "MMDD" か Date */
  transferDate: string | Date;
  bankCode: string;
  bankName: string;
  branchCode: string;
  branchName: string;
  accountType: 1 | 2 | 4 | 9;
  accountNumber: string;
}

export interface ZenginTransfer {
  bankCode: string;
  bankName: string;
  branchCode: string;
  branchName: string;
  accountType: 1 | 2 | 4 | 9;
  accountNumber: string;
  payeeName: string;
  amount: number;
  customerCode1?: string;
  customerCode2?: string;
  /** 新規コード: 1 = 第 1 回の振込、2 = 変更、0 = その他 */
  newCode?: 0 | 1 | 2;
}

const digits = (v: string | number, n: number, label: string) => {
  const s = String(v);
  if (!new RegExp(`^\\d{1,${n}}$`).test(s)) throw new RangeError(`${label} は ${n} 桁以内の数字: "${s}"`);
  return s.padStart(n, '0');
};

export function buildZenginFile(header: ZenginHeader, transfers: ZenginTransfer[], { lineBreak = '\r\n' }: { lineBreak?: string } = {}): { text: string; bytes: Uint8Array; count: number; total: number } {
  const mmdd = header.transferDate instanceof Date ? `${String(header.transferDate.getMonth() + 1).padStart(2, '0')}${String(header.transferDate.getDate()).padStart(2, '0')}` : header.transferDate;
  if (!/^(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(mmdd)) throw new RangeError(`振込指定日は MMDD: "${mmdd}"`);
  const lines = [
    formatRecord({ typeCode: header.typeCode ?? 21, requesterCode: digits(header.requesterCode, 10, '依頼人コード'), requesterName: toZenginKana(header.requesterName), transferDate: mmdd, bankCode: digits(header.bankCode, 4, '仕向銀行番号'), bankName: toZenginKana(header.bankName), branchCode: digits(header.branchCode, 3, '仕向支店番号'), branchName: toZenginKana(header.branchName), accountType: header.accountType, accountNumber: digits(header.accountNumber, 7, '口座番号') }, HEADER),
  ];
  let total = 0;
  transfers.forEach((t, i) => {
    if (!Number.isInteger(t.amount) || t.amount <= 0 || t.amount > 9_999_999_999) throw new RangeError(`${i + 1} 件目: 金額は 1〜9,999,999,999 の整数: ${t.amount}`);
    total += t.amount;
    try {
      lines.push(formatRecord({ bankCode: digits(t.bankCode, 4, '銀行番号'), bankName: toZenginKana(t.bankName), branchCode: digits(t.branchCode, 3, '支店番号'), branchName: toZenginKana(t.branchName), accountType: t.accountType, accountNumber: digits(t.accountNumber, 7, '口座番号'), payeeName: toZenginKana(t.payeeName), amount: t.amount, newCode: t.newCode ?? 0, customerCode1: t.customerCode1 ?? '', customerCode2: t.customerCode2 ?? '' }, DATA));
    } catch (e) {
      throw new RangeError(`${i + 1} 件目: ${(e as Error).message}`);
    }
  });
  if (total > 999_999_999_999) throw new RangeError('合計金額が 12 桁を超えます');
  lines.push(formatRecord({ count: transfers.length, total }, TRAILER), formatRecord({}, END));
  for (const l of lines) if (l.length !== 120) throw new Error('internal: record length');
  const text = lines.join(lineBreak) + lineBreak;
  return { text, bytes: encodeSjisSingleByte(text), count: transfers.length, total };
}

/** 全銀ファイルを読み、トレーラーの件数・合計を突き合わせる */
export function parseZenginFile(text: string) {
  const recs = parseFile(text, (l) => ({ '1': HEADER, '2': DATA, '8': TRAILER, '9': END })[l[0]!] ?? null);
  const header = recs.find((r) => r.layout === HEADER)?.record;
  const data = recs.filter((r) => r.layout === DATA).map((r) => r.record);
  const trailer = recs.find((r) => r.layout === TRAILER)?.record;
  if (!header || !trailer) throw new RangeError('ヘッダーまたはトレーラーがありません');
  const total = data.reduce((n, d) => n + Number(d.amount), 0);
  const problems: string[] = [];
  if (Number(trailer.count) !== data.length) problems.push(`件数が合いません（トレーラー ${trailer.count} / データ ${data.length}）`);
  if (Number(trailer.total) !== total) problems.push(`合計金額が合いません（トレーラー ${trailer.total} / データ ${total}）`);
  return { header, data, trailer, problems, recordWidth: recordWidth(DATA) };
}
