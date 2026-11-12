/**
 * 請求書・見積書・納品書・領収書を、印刷（A4）と PDF 保存に向いた 1 枚の HTML として作る。
 * 適格請求書（インボイス）に必要な項目（登録番号・取引年月日・税率ごとの対価と消費税額・軽減税率の印）を出し、足りない項目は checkQualifiedInvoice で分かる。
 * 税額は jpTax.summarizeInvoice で「税率ごとに 1 回だけ」端数処理する。値はすべてエスケープし、外部のファイル（フォント・画像・スクリプト）は読み込まない。
 * PDF にするには、ブラウザの印刷か、Playwright などの page.pdf() を使う（このモジュールは PDF のバイト列は作らない）。
 */
import { summarizeInvoice, type InvoiceSummary, type PriceMode } from './jpTax';
import { divideRound, type Rounding } from './money';

export type DocumentKind = 'invoice' | 'quote' | 'delivery' | 'receipt';
export type Party = { name: string; honorific?: '御中' | '様' | ''; postalCode?: string; address?: string; tel?: string; email?: string; /** 適格請求書発行事業者の登録番号（T + 13 桁）。 */ registrationNumber?: string; contact?: string };
export type InvoiceItem = {
  description: string;
  /** 数量（小数第 3 位まで）。 */
  quantity: number;
  unit?: string;
  /** 単価（円・整数）。値引きは負数。 */
  unitPrice: number;
  /** 税率（%）。 */
  rate: number;
  /** 取引年月日（明細ごとに違う場合）。 */
  date?: string;
  /** 軽減税率の対象。省略時は税率 8% の明細を対象とみなす。 */
  reduced?: boolean;
};
export type InvoiceInput = {
  kind?: DocumentKind;
  number: string;
  /** 発行日（YYYY-MM-DD）。 */
  issueDate: string;
  /** 取引年月日（YYYY-MM-DD、または '2026年4月分' のような期間の表記）。省略時は発行日。 */
  transactionDate?: string;
  /** 支払期限（請求書）／有効期限（見積書）。 */
  dueDate?: string;
  subject?: string;
  seller: Party;
  buyer: Party;
  items: readonly InvoiceItem[];
  priceMode?: PriceMode;
  /** 消費税の端数処理（税率ごとに 1 回）。既定は切り捨て。 */
  rounding?: Rounding;
  /** 数量 × 単価の端数処理。既定は切り捨て。 */
  lineRounding?: Rounding;
  bank?: { bankName: string; branch: string; accountType: '普通' | '当座'; accountNumber: string; holder: string };
  notes?: string;
};
export type RenderedInvoice = { html: string; lines: { amount: number; reduced: boolean }[]; summary: InvoiceSummary; /** 適格請求書として不足している項目（空なら充足）。 */ missing: string[] };
export class InvoiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvoiceError';
  }
}

const TITLES: Record<DocumentKind, string> = { invoice: '請求書', quote: '御見積書', delivery: '納品書', receipt: '領収書' };
const esc = (s: unknown) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const multiline = (s: string) => esc(s).replace(/\r?\n/g, '<br>');
export const formatYen = (n: number) => `${n < 0 ? '-' : ''}¥${Math.abs(n).toLocaleString('en-US')}`;
const isDate = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return false; const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)); return d.getUTCFullYear() === +m[1]! && d.getUTCMonth() === +m[2]! - 1 && d.getUTCDate() === +m[3]!; };
/** 'YYYY-MM-DD' を '2026年4月1日' にする。それ以外の表記（'2026年4月分' など）はそのまま返す。 */
export const formatJpDate = (s: string) => (isDate(s) ? `${+s.slice(0, 4)}年${+s.slice(5, 7)}月${+s.slice(8, 10)}日` : s);

/** 明細の金額（数量 × 単価）を整数の円で求める。 */
export function lineAmount(item: InvoiceItem, rounding: Rounding = 'floor'): number {
  if (!Number.isFinite(item.quantity)) throw new InvoiceError(`数量が不正です: ${item.description}`);
  const q = Math.round(item.quantity * 1000);
  if (Math.abs(q / 1000 - item.quantity) > 1e-9) throw new InvoiceError(`数量は小数第 3 位までにしてください: ${item.description}`);
  if (!Number.isSafeInteger(item.unitPrice)) throw new InvoiceError(`単価は整数の円で指定してください: ${item.description}`);
  const product = q * item.unitPrice;
  if (!Number.isSafeInteger(product)) throw new InvoiceError(`金額が大きすぎます: ${item.description}`);
  return divideRound(product, 1000, rounding);
}

/** 適格請求書の記載事項のうち、足りないものを返す（空なら充足）。様式の確認であり、税務上の判断ではない。 */
export function checkQualifiedInvoice(input: InvoiceInput): string[] {
  const missing: string[] = [];
  if (!input.seller.name.trim()) missing.push('発行者の氏名または名称');
  if (!/^T\d{13}$/.test(input.seller.registrationNumber ?? '')) missing.push('発行者の登録番号（T + 13 桁）');
  if (!input.buyer.name.trim()) missing.push('交付を受ける事業者の氏名または名称');
  if (!(input.transactionDate ?? input.issueDate).trim() && !input.items.every((i) => i.date)) missing.push('取引年月日');
  if (!input.items.length || input.items.some((i) => !i.description.trim())) missing.push('取引の内容');
  return missing;
}

const CSS = `
*{box-sizing:border-box}
html{font-family:'Hiragino Sans','Yu Gothic','Meiryo','Noto Sans JP',sans-serif;font-size:10.5pt;line-height:1.5;color:#111}
body{margin:0;background:#fff}
.sheet{width:210mm;min-height:297mm;margin:0 auto;padding:18mm 16mm}
h1{font-size:20pt;letter-spacing:.5em;text-align:center;margin:0 0 8mm;font-weight:600}
.head{display:flex;justify-content:space-between;gap:10mm}
.buyer{flex:1}.buyer .name{font-size:14pt;border-bottom:1px solid #111;padding-bottom:1mm;margin-bottom:2mm}
.meta{text-align:right;white-space:nowrap}
.seller{margin-top:4mm;text-align:left;display:inline-block;white-space:normal;max-width:80mm}
.seller .name{font-size:12pt;font-weight:600}
.total{margin:8mm 0 6mm;display:flex;align-items:baseline;gap:6mm;border-bottom:2px solid #111;width:fit-content;padding:0 2mm 1mm}
.total strong{font-size:18pt}
table{width:100%;border-collapse:collapse}
th,td{border:1px solid #888;padding:1.5mm 2mm;vertical-align:top}
th{background:#f0f0f0;font-weight:600;text-align:center;white-space:nowrap}
td.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
td.c{text-align:center;white-space:nowrap}
tr{break-inside:avoid}
thead{display:table-header-group}
.sums{width:95mm;margin:4mm 0 0 auto}
.sums th{text-align:left}
.box{margin-top:6mm;border:1px solid #888;padding:2mm 3mm;break-inside:avoid}
.box h2{font-size:10pt;margin:0 0 1mm}
.small{font-size:9pt;color:#333}
@page{size:A4;margin:0}
@media print{.sheet{width:auto;min-height:0}}
`.trim().replace(/\n/g, '');

/** 帳票の HTML と集計結果を返す。金額・日付・税率が不正な場合は例外。 */
export function renderInvoice(input: InvoiceInput): RenderedInvoice {
  const kind = input.kind ?? 'invoice';
  if (!Object.hasOwn(TITLES, kind)) throw new InvoiceError(`未対応の帳票です: ${String(kind)}`);
  if (!input.number.trim()) throw new InvoiceError('番号が空です');
  if (!isDate(input.issueDate)) throw new InvoiceError(`発行日が不正です: ${input.issueDate}`);
  if (input.dueDate !== undefined && !isDate(input.dueDate)) throw new InvoiceError(`期限が不正です: ${input.dueDate}`);
  if (!input.items.length) throw new InvoiceError('明細がありません');
  for (const i of input.items) if (i.date !== undefined && !isDate(i.date)) throw new InvoiceError(`明細の日付が不正です: ${i.date}`);
  const priceMode = input.priceMode ?? 'exclusive';
  const lines = input.items.map((item) => ({ amount: lineAmount(item, input.lineRounding), reduced: item.reduced ?? item.rate === 8 }));
  let summary: InvoiceSummary;
  try {
    summary = summarizeInvoice(input.items.map((item, i) => ({ amount: lines[i]!.amount, rate: item.rate })), { priceMode, rounding: input.rounding });
  } catch (error) {
    throw new InvoiceError(error instanceof Error ? error.message : String(error));
  }
  const anyReduced = lines.some((l) => l.reduced);
  const party = (p: Party) => [p.postalCode ? `〒${esc(p.postalCode)}` : '', p.address ? multiline(p.address) : '', p.tel ? `TEL: ${esc(p.tel)}` : '', p.email ? esc(p.email) : '', p.contact ? `担当: ${esc(p.contact)}` : ''].filter(Boolean).join('<br>');
  const dueLabel = kind === 'quote' ? '有効期限' : 'お支払期限';
  const totalLabel = kind === 'quote' ? '御見積金額' : kind === 'receipt' ? '領収金額' : kind === 'delivery' ? '合計金額' : 'ご請求金額';
  const lead = { invoice: '下記のとおりご請求申し上げます。', quote: '下記のとおりお見積り申し上げます。', delivery: '下記のとおり納品いたしました。', receipt: '下記の金額を正に領収いたしました。' }[kind];
  const showDate = input.items.some((i) => i.date);
  const rows = input.items.map((item, i) => `<tr>${showDate ? `<td class="c">${item.date ? esc(formatJpDate(item.date)) : ''}</td>` : ''}<td>${multiline(item.description)}${lines[i]!.reduced ? ' ※' : ''}</td><td class="n">${esc(item.quantity.toLocaleString('en-US', { maximumFractionDigits: 3 }))}${item.unit ? ` ${esc(item.unit)}` : ''}</td><td class="n">${formatYen(item.unitPrice)}</td><td class="c">${esc(item.rate)}%</td><td class="n">${formatYen(lines[i]!.amount)}</td></tr>`);
  const sums = [
    ...summary.byRate.map((r) => `<tr><th>${esc(r.rate)}% 対象${priceMode === 'inclusive' ? '（税込）' : '（税抜）'}</th><td class="n">${formatYen(priceMode === 'inclusive' ? r.total : r.subtotal)}</td></tr><tr><th>${priceMode === 'inclusive' ? '内 ' : ''}消費税（${esc(r.rate)}%）</th><td class="n">${formatYen(r.tax)}</td></tr>`),
    `<tr><th>合計（税込）</th><td class="n"><strong>${formatYen(summary.total)}</strong></td></tr>`,
  ];
  const html = [
    '<!doctype html>',
    '<html lang="ja">',
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(TITLES[kind])} ${esc(input.number)}</title><style>${CSS}</style></head>`,
    '<body><div class="sheet">',
    `<h1>${TITLES[kind]}</h1>`,
    '<div class="head">',
    `<div class="buyer"><div class="name">${esc(input.buyer.name)} ${esc(input.buyer.honorific ?? '御中')}</div><div class="small">${party(input.buyer)}</div>${input.subject ? `<p>件名: ${esc(input.subject)}</p>` : ''}<p>${lead}</p></div>`,
    `<div class="meta">No. ${esc(input.number)}<br>発行日: ${esc(formatJpDate(input.issueDate))}<br><div class="seller"><div class="name">${esc(input.seller.name)}</div><div class="small">${party(input.seller)}${input.seller.registrationNumber ? `<br>登録番号: ${esc(input.seller.registrationNumber)}` : ''}</div></div></div>`,
    '</div>',
    `<div class="total"><span>${totalLabel}</span><strong>${formatYen(summary.total)}</strong><span>（税込）</span></div>`,
    `<p class="small">取引年月日: ${esc(formatJpDate(input.transactionDate ?? input.issueDate))}${input.dueDate ? `　${dueLabel}: ${esc(formatJpDate(input.dueDate))}` : ''}</p>`,
    `<table><thead><tr>${showDate ? '<th>日付</th>' : ''}<th>品目</th><th>数量</th><th>単価</th><th>税率</th><th>金額${priceMode === 'inclusive' ? '（税込）' : '（税抜）'}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`,
    `<table class="sums"><tbody>${sums.join('')}</tbody></table>`,
    anyReduced ? '<p class="small">※ は軽減税率の対象です。</p>' : '',
    input.bank && kind === 'invoice' ? `<div class="box"><h2>お振込先</h2>${esc(input.bank.bankName)} ${esc(input.bank.branch)}　${esc(input.bank.accountType)} ${esc(input.bank.accountNumber)}<br>口座名義: ${esc(input.bank.holder)}<br><span class="small">振込手数料は貴社にてご負担をお願いいたします。</span></div>` : '',
    input.notes ? `<div class="box"><h2>備考</h2>${multiline(input.notes)}</div>` : '',
    '</div></body></html>',
  ].filter(Boolean).join('\n');
  return { html, lines, summary, missing: checkQualifiedInvoice(input) };
}
