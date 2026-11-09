/**
 * 日本のデジタルインボイス（Peppol の JP PINT、UBL 2.1 の Invoice）の作成・読み取り・検証。電子インボイスの送受信ゲートウェイや請求書の取り込みの中核。
 * - buildInvoice: 請求書のデータから JP PINT の XML を作る。税率ごとの課税対象額・税額・合計は computeTotals で計算（税額は税率ごとに 1 回だけ端数処理）。売り手の登録番号（T + 13 桁）が必須
 * - parseInvoice: 受け取った XML を請求書のデータにする（宣言された合計・税内訳も declared に保持。DOCTYPE・ENTITY は拒否）
 * - validateInvoice: 公開されている規則のうち、よく落ちるものを検査して { rule, level, message } の一覧にする
 *     仕様 ID・プロセス ID・種別 380・売り手の税 ID（T + 13 桁）・税スキーム VAT・円・期間（請求期間か明細の期間が必須）・各明細の税区分と税率
 *     税額の規則（課税対象額 × 税率 ÷ 100 の切り捨て〜切り上げの範囲の整数。S 以外は 0）・E/G/O の内訳の数・合計の整合（明細の合計・税抜・税合計・税込・支払額）
 * - computeTotals: 合計・税率別の内訳の計算だけ（画面のプレビュー用）
 * 規則は docs.peppol.eu の JP PINT（2026-05-18 版）の公開内容に基づく一部。完全な Schematron の代わりにはならない。送信は Peppol のアクセスポイント経由（ここでは扱わない）。
 */
import { child, children, parseXml, pick, tag, textOf, type XmlNode } from './xmlLite';
import { parseInvoiceNumber } from './invoiceNumber';

export const SPEC_ID = 'urn:peppol:pint:billing-1@jp-1';
export const PROCESS_ID = 'urn:peppol:bis:billing';
const NS = { inv: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2', cac: 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2', cbc: 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2' };

export type TaxCategory = 'S' | 'Z' | 'E' | 'G' | 'O';
export type Party = { name: string; /** 電子アドレス: 0188 = 法人番号、0221 = 適格請求書発行事業者の登録番号。 */ endpoint?: { scheme: string; id: string }; /** 登録番号（T + 13 桁）。 */ taxId?: string; street?: string; city?: string; postalCode?: string; country?: string };
export type Line = { id: string; name: string; quantity: number; /** UN/ECE Rec.20 の単位コード（C62 = 個、MON = 月、HUR = 時間 など）。 */ unit: string; /** 税抜の単価。 */ unitPrice: number; category: TaxCategory; /** 税率（%）。S・Z・E・G は必須（E・G・Z は 0）、O は付けない。 */ rate?: number; /** 読み取った明細の金額（作るときは省略すると数量 × 単価）。 */ netAmount?: number; period?: { start: string; end: string } };
export type Adjustment = { charge: boolean; amount: number; reason?: string; category: TaxCategory; rate?: number };
export type Declared = { taxTotal?: number; subtotals: { taxable?: number; tax?: number; category?: string; rate?: number; scheme?: string }[]; lineExtension?: number; allowanceTotal?: number; chargeTotal?: number; taxExclusive?: number; taxInclusive?: number; prepaid?: number; rounding?: number; payable?: number; taxTotalCurrencies: string[]; currencyIds: string[] };
export type Invoice = {
  specId?: string; processId?: string; number: string; issueDate: string; dueDate?: string; typeCode?: string; currency: string; taxCurrency?: string; period?: { start: string; end: string };
  buyerReference?: string; note?: string; seller: Party; buyer: Party; lines: Line[]; adjustments?: Adjustment[]; prepaid?: number; rounding?: number;
  payment?: { code: string; accountId?: string; accountName?: string; bankId?: string }; declared?: Declared;
};
export type Rounding = 'floor' | 'round' | 'ceil';
export type Issue = { rule: string; level: 'fatal' | 'warning'; message: string };

const R = (x: number, m: Rounding) => (m === 'floor' ? Math.floor(x + 1e-9) : m === 'ceil' ? Math.ceil(x - 1e-9) : Math.round(x + 1e-9 * Math.sign(x)));
const r2 = (x: number) => Math.round(x * 100) / 100;
const amt = (n: number) => (Number.isInteger(n) ? String(n) : r2(n).toFixed(2));
const REAL = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export type Totals = { nets: number[]; groups: { category: TaxCategory; rate?: number; taxable: number; tax: number }[]; lineExtension: number; allowanceTotal: number; chargeTotal: number; taxExclusive: number; taxTotal: number; taxInclusive: number; prepaid: number; rounding: number; payable: number };
/** 合計と税率ごとの内訳。税額は S のとき「課税対象額 × 税率 ÷ 100」を税率ごとに 1 回だけ端数処理する（既定は四捨五入。floor / ceil も可）。 */
export function computeTotals(inv: Pick<Invoice, 'lines' | 'adjustments' | 'prepaid' | 'rounding'>, o: { taxRounding?: Rounding; lineRounding?: Rounding } = {}): Totals {
  const tr = o.taxRounding ?? 'round', lr = o.lineRounding ?? 'round';
  const nets = inv.lines.map((l) => { if (!Number.isFinite(l.quantity) || !Number.isFinite(l.unitPrice)) throw new RangeError(`invalid line ${l.id}`); return l.netAmount ?? R(l.quantity * l.unitPrice, lr); });
  const g = new Map<string, { category: TaxCategory; rate?: number; taxable: number }>();
  const add = (category: TaxCategory, rate: number | undefined, v: number) => { const k = `${category}|${rate ?? ''}`; const e = g.get(k) ?? { category, ...(rate === undefined ? {} : { rate }), taxable: 0 }; e.taxable += v; g.set(k, e); };
  inv.lines.forEach((l, i) => add(l.category, l.rate, nets[i]!));
  let allow = 0, charge = 0;
  for (const a of inv.adjustments ?? []) { if (!(a.amount >= 0)) throw new RangeError('adjustment amount must be non-negative'); if (a.charge) { charge += a.amount; add(a.category, a.rate, a.amount); } else { allow += a.amount; add(a.category, a.rate, -a.amount); } }
  const groups = [...g.values()].map((x) => ({ ...x, taxable: r2(x.taxable), tax: x.category === 'S' && x.rate ? R((x.taxable * x.rate) / 100, tr) : 0 }));
  const lineExtension = r2(nets.reduce((s, x) => s + x, 0)); const taxExclusive = r2(lineExtension - allow + charge);
  const taxTotal = groups.reduce((s, x) => s + x.tax, 0); const taxInclusive = r2(taxExclusive + taxTotal);
  const prepaid = inv.prepaid ?? 0, rounding = inv.rounding ?? 0;
  return { nets, groups, lineExtension, allowanceTotal: r2(allow), chargeTotal: r2(charge), taxExclusive, taxTotal, taxInclusive, prepaid, rounding, payable: r2(taxInclusive - prepaid + rounding) };
}

function party(p: Party, withTax: boolean): string {
  return tag('cac:Party', {}, [
    p.endpoint ? tag('cbc:EndpointID', { schemeID: p.endpoint.scheme }, p.endpoint.id) : undefined,
    tag('cac:PartyName', {}, [tag('cbc:Name', {}, p.name)]),
    p.street || p.city || p.postalCode || p.country ? tag('cac:PostalAddress', {}, [p.street ? tag('cbc:StreetName', {}, p.street) : undefined, p.city ? tag('cbc:CityName', {}, p.city) : undefined, p.postalCode ? tag('cbc:PostalZone', {}, p.postalCode) : undefined, tag('cac:Country', {}, [tag('cbc:IdentificationCode', {}, p.country ?? 'JP')])]) : undefined,
    withTax && p.taxId ? tag('cac:PartyTaxScheme', {}, [tag('cbc:CompanyID', {}, p.taxId), tag('cac:TaxScheme', {}, [tag('cbc:ID', {}, 'VAT')])]) : undefined,
    tag('cac:PartyLegalEntity', {}, [tag('cbc:RegistrationName', {}, p.name)]),
  ]);
}
const taxCat = (tagName: string, c: TaxCategory, rate: number | undefined) => tag(tagName, {}, [tag('cbc:ID', {}, c), rate === undefined ? undefined : tag('cbc:Percent', {}, String(rate)), tag('cac:TaxScheme', {}, [tag('cbc:ID', {}, 'VAT')])]);

export function buildInvoice(inv: Invoice, o: { taxRounding?: Rounding; lineRounding?: Rounding } = {}): { xml: string; totals: Totals } {
  if (inv.currency !== 'JPY') throw new RangeError('currency must be JPY');
  if (!inv.number || !REAL(inv.issueDate) || (inv.dueDate && !REAL(inv.dueDate))) throw new RangeError('invalid number or date');
  if (inv.lines.length === 0) throw new RangeError('at least one line is required');
  const seller = inv.seller.taxId ? parseInvoiceNumber(inv.seller.taxId) : { valid: false as const };
  if (!seller.valid) throw new RangeError('seller.taxId must be T + 13 digits');
  for (const l of inv.lines) {
    if (l.category === 'O' ? l.rate !== undefined : l.rate === undefined) throw new RangeError(`line ${l.id}: rate is required except for category O (and must be absent for O)`);
    if ((l.category === 'E' || l.category === 'G' || l.category === 'Z') && l.rate !== 0) throw new RangeError(`line ${l.id}: rate must be 0 for ${l.category}`);
  }
  const t = computeTotals(inv, o); const period = inv.period ?? { start: inv.issueDate, end: inv.issueDate };
  const cur = { currencyID: 'JPY' };
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + tag('Invoice', { xmlns: NS.inv, 'xmlns:cac': NS.cac, 'xmlns:cbc': NS.cbc }, [
    tag('cbc:CustomizationID', {}, inv.specId ?? SPEC_ID), tag('cbc:ProfileID', {}, inv.processId ?? PROCESS_ID), tag('cbc:ID', {}, inv.number), tag('cbc:IssueDate', {}, inv.issueDate),
    inv.dueDate ? tag('cbc:DueDate', {}, inv.dueDate) : undefined, tag('cbc:InvoiceTypeCode', {}, '380'), inv.note ? tag('cbc:Note', {}, inv.note) : undefined, tag('cbc:DocumentCurrencyCode', {}, 'JPY'),
    inv.buyerReference ? tag('cbc:BuyerReference', {}, inv.buyerReference) : undefined,
    tag('cac:InvoicePeriod', {}, [tag('cbc:StartDate', {}, period.start), tag('cbc:EndDate', {}, period.end)]),
    tag('cac:AccountingSupplierParty', {}, [party(inv.seller, true)]), tag('cac:AccountingCustomerParty', {}, [party(inv.buyer, true)]),
    inv.payment ? tag('cac:PaymentMeans', {}, [tag('cbc:PaymentMeansCode', {}, inv.payment.code), inv.payment.accountId ? tag('cac:PayeeFinancialAccount', {}, [tag('cbc:ID', {}, inv.payment.accountId), inv.payment.accountName ? tag('cbc:Name', {}, inv.payment.accountName) : undefined, inv.payment.bankId ? tag('cac:FinancialInstitutionBranch', {}, [tag('cbc:ID', {}, inv.payment.bankId)]) : undefined]) : undefined]) : undefined,
    ...(inv.adjustments ?? []).map((a) => tag('cac:AllowanceCharge', {}, [tag('cbc:ChargeIndicator', {}, String(a.charge)), a.reason ? tag('cbc:AllowanceChargeReason', {}, a.reason) : undefined, tag('cbc:Amount', cur, amt(a.amount)), taxCat('cac:TaxCategory', a.category, a.rate)])),
    tag('cac:TaxTotal', {}, [tag('cbc:TaxAmount', cur, amt(t.taxTotal)), ...t.groups.map((g) => tag('cac:TaxSubtotal', {}, [tag('cbc:TaxableAmount', cur, amt(g.taxable)), tag('cbc:TaxAmount', cur, amt(g.tax)), taxCat('cac:TaxCategory', g.category, g.rate)]))]),
    tag('cac:LegalMonetaryTotal', {}, [tag('cbc:LineExtensionAmount', cur, amt(t.lineExtension)), tag('cbc:TaxExclusiveAmount', cur, amt(t.taxExclusive)), tag('cbc:TaxInclusiveAmount', cur, amt(t.taxInclusive)),
      t.allowanceTotal ? tag('cbc:AllowanceTotalAmount', cur, amt(t.allowanceTotal)) : undefined, t.chargeTotal ? tag('cbc:ChargeTotalAmount', cur, amt(t.chargeTotal)) : undefined, t.prepaid ? tag('cbc:PrepaidAmount', cur, amt(t.prepaid)) : undefined, t.rounding ? tag('cbc:PayableRoundingAmount', cur, amt(t.rounding)) : undefined, tag('cbc:PayableAmount', cur, amt(t.payable))]),
    ...inv.lines.map((l, i) => tag('cac:InvoiceLine', {}, [tag('cbc:ID', {}, l.id), tag('cbc:InvoicedQuantity', { unitCode: l.unit }, String(l.quantity)), tag('cbc:LineExtensionAmount', cur, amt(t.nets[i]!)),
      l.period ? tag('cac:InvoicePeriod', {}, [tag('cbc:StartDate', {}, l.period.start), tag('cbc:EndDate', {}, l.period.end)]) : undefined,
      tag('cac:Item', {}, [tag('cbc:Name', {}, l.name), taxCat('cac:ClassifiedTaxCategory', l.category, l.rate)]), tag('cac:Price', {}, [tag('cbc:PriceAmount', cur, String(l.unitPrice))])])),
  ]);
  return { xml, totals: t };
}

const num = (s: string | undefined): number | undefined => (s === undefined || s.trim() === '' ? undefined : Number.isFinite(Number(s)) ? Number(s) : NaN);
function partyOf(p: XmlNode | undefined): Party {
  const ep = pick(p, 'EndpointID');
  const tax = children(p, 'PartyTaxScheme').find((x) => (textOf(x, 'TaxScheme/ID') ?? 'VAT') === 'VAT') ?? child(p, 'PartyTaxScheme');
  return { name: textOf(p, 'PartyLegalEntity/RegistrationName') ?? textOf(p, 'PartyName/Name') ?? '', ...(ep ? { endpoint: { scheme: ep.attrs.schemeID ?? '', id: ep.text } } : {}), ...(tax ? { taxId: textOf(tax, 'CompanyID') ?? '' } : {}),
    street: textOf(p, 'PostalAddress/StreetName'), city: textOf(p, 'PostalAddress/CityName'), postalCode: textOf(p, 'PostalAddress/PostalZone'), country: textOf(p, 'PostalAddress/Country/IdentificationCode') };
}
/** XML を請求書のデータにする。形式が壊れていれば XmlError、UBL の Invoice でなければ RangeError。 */
export function parseInvoice(xml: string): Invoice {
  const root = parseXml(xml);
  if (root.name !== 'Invoice' || root.ns !== NS.inv) throw new RangeError('UBL 2.1 の Invoice ではありません');
  const ids: string[] = []; const walk = (n: XmlNode) => { if (n.attrs.currencyID) ids.push(n.attrs.currencyID); n.children.forEach(walk); }; walk(root);
  const taxTotals = children(root, 'TaxTotal'); const main = taxTotals[0];
  const money = (path: string) => num(textOf(pick(root, 'LegalMonetaryTotal'), path));
  const lines: Line[] = children(root, 'InvoiceLine').map((l) => {
    const cat = pick(l, 'Item/ClassifiedTaxCategory'); const per = pick(l, 'InvoicePeriod');
    return { id: textOf(l, 'ID') ?? '', name: textOf(l, 'Item/Name') ?? '', quantity: num(textOf(l, 'InvoicedQuantity')) ?? NaN, unit: pick(l, 'InvoicedQuantity')?.attrs.unitCode ?? '', unitPrice: num(textOf(l, 'Price/PriceAmount')) ?? NaN,
      category: (textOf(cat, 'ID') ?? '') as TaxCategory, ...(num(textOf(cat, 'Percent')) === undefined ? {} : { rate: num(textOf(cat, 'Percent')) }), netAmount: num(textOf(l, 'LineExtensionAmount')),
      ...(per ? { period: { start: textOf(per, 'StartDate') ?? '', end: textOf(per, 'EndDate') ?? '' } } : {}) };
  });
  const adjustments: Adjustment[] = children(root, 'AllowanceCharge').map((a) => ({ charge: textOf(a, 'ChargeIndicator') === 'true', amount: num(textOf(a, 'Amount')) ?? NaN, reason: textOf(a, 'AllowanceChargeReason'), category: (textOf(a, 'TaxCategory/ID') ?? '') as TaxCategory, ...(num(textOf(a, 'TaxCategory/Percent')) === undefined ? {} : { rate: num(textOf(a, 'TaxCategory/Percent')) }) }));
  const per = child(root, 'InvoicePeriod'); const pm = child(root, 'PaymentMeans');
  return {
    specId: textOf(root, 'CustomizationID'), processId: textOf(root, 'ProfileID'), number: textOf(root, 'ID') ?? '', issueDate: textOf(root, 'IssueDate') ?? '', dueDate: textOf(root, 'DueDate'), typeCode: textOf(root, 'InvoiceTypeCode'),
    currency: textOf(root, 'DocumentCurrencyCode') ?? '', taxCurrency: textOf(root, 'TaxCurrencyCode'), ...(per ? { period: { start: textOf(per, 'StartDate') ?? '', end: textOf(per, 'EndDate') ?? '' } } : {}), buyerReference: textOf(root, 'BuyerReference'), note: textOf(root, 'Note'),
    seller: partyOf(pick(root, 'AccountingSupplierParty/Party')), buyer: partyOf(pick(root, 'AccountingCustomerParty/Party')), lines, adjustments,
    ...(pm ? { payment: { code: textOf(pm, 'PaymentMeansCode') ?? '', accountId: textOf(pm, 'PayeeFinancialAccount/ID'), accountName: textOf(pm, 'PayeeFinancialAccount/Name'), bankId: textOf(pm, 'PayeeFinancialAccount/FinancialInstitutionBranch/ID') } } : {}),
    declared: {
      taxTotal: num(textOf(main, 'TaxAmount')), taxTotalCurrencies: taxTotals.map((t) => pick(t, 'TaxAmount')?.attrs.currencyID ?? ''), currencyIds: ids,
      subtotals: children(main, 'TaxSubtotal').map((s) => ({ taxable: num(textOf(s, 'TaxableAmount')), tax: num(textOf(s, 'TaxAmount')), category: textOf(s, 'TaxCategory/ID'), rate: num(textOf(s, 'TaxCategory/Percent')), scheme: textOf(s, 'TaxCategory/TaxScheme/ID') })),
      lineExtension: money('LineExtensionAmount'), allowanceTotal: money('AllowanceTotalAmount'), chargeTotal: money('ChargeTotalAmount'), taxExclusive: money('TaxExclusiveAmount'), taxInclusive: money('TaxInclusiveAmount'), prepaid: money('PrepaidAmount'), rounding: money('PayableRoundingAmount'), payable: money('PayableAmount'),
    },
  };
}

const eq = (a: number | undefined, b: number) => a !== undefined && Math.abs(a - b) < 0.005;
const dec = (n: number | undefined) => n !== undefined && Math.abs(n * 100 - Math.round(n * 100)) > 1e-6;
/** 規則の検査。入力は parseInvoice の結果（declared が無ければ、金額は computeTotals で作った値を宣言とみなして合計の検査をしない）。 */
export function validateInvoice(inv: Invoice): Issue[] {
  const out: Issue[] = []; const bad = (rule: string, message: string, level: Issue['level'] = 'fatal') => out.push({ rule, level, message });
  const d = inv.declared;
  if (!inv.specId?.startsWith(SPEC_ID) && !inv.specId?.startsWith('urn:fdc:peppol:jp:billing:3.0')) bad('ALIGNED-IBRP-001-JP', `仕様 ID が JP PINT ではありません: ${inv.specId ?? '(なし)'}`);
  if (!inv.processId?.startsWith(PROCESS_ID) && !inv.processId?.startsWith('urn:fdc:peppol.eu:2017:poacc:billing:01:1.0')) bad('ALIGNED-IBRP-002-JP', `プロセス ID が不正です: ${inv.processId ?? '(なし)'}`);
  if (!inv.number) bad('IBR-002', '請求書番号がありません');
  if (!REAL(inv.issueDate)) bad('IBR-003', '発行日が実在の日付ではありません');
  if (inv.typeCode !== '380') bad('ALIGNED-IBRP-CL-02-JP', `種別コードは 380 のみです: ${inv.typeCode ?? '(なし)'}`);
  if (inv.currency !== 'JPY') bad('IBR-126', `通貨は JPY です: ${inv.currency || '(なし)'}`);
  if (inv.taxCurrency && inv.taxCurrency !== 'JPY') bad('ALIGNED-IBR-JP-05', '税の会計通貨は JPY です');
  if (!inv.seller.name) bad('IBR-006', '売り手の名称がありません');
  if (!inv.buyer.name) bad('IBR-007', '買い手の名称がありません');
  // 売り手の税 ID
  const T = inv.seller.taxId;
  if (!T) bad('ALIGNED-IBR-JP-04', '売り手の税 ID（登録番号）がありません');
  else {
    const ref = inv.period?.start || inv.lines.map((l) => l.period?.start).filter(Boolean).sort()[0] || inv.issueDate;
    const pt = parseInvoiceNumber(T);
    if (ref >= '2023-10-01' && !pt.valid) bad('ALIGNED-IBR-JP-01', `期間が 2023-10-01 以後の請求書は、売り手の税 ID が T + 13 桁です: ${T.slice(0, 20)}`);
  }
  if (inv.seller.endpoint) {
    const { scheme, id } = inv.seller.endpoint;
    if (scheme !== '0188' && scheme !== '0221') bad('CHECK-EAS', `電子アドレスのスキームは 0188（法人番号）か 0221（登録番号）が想定です: ${scheme}`, 'warning');
    else if (scheme === '0188' && !/^\d{13}$/.test(id)) bad('CHECK-EAS', '0188 の ID は法人番号 13 桁です', 'warning');
    else if (scheme === '0221' && !/^T\d{13}$/.test(id)) bad('CHECK-EAS', '0221 の ID は T + 13 桁です', 'warning');
  }
  if (!(inv.period?.start && inv.period.end) && !inv.lines.some((l) => l.period)) bad('ALIGNED-IBRP-052', '請求期間（InvoicePeriod）か明細の期間が必要です');
  if (inv.period && (!REAL(inv.period.start) || !REAL(inv.period.end) || inv.period.start > inv.period.end)) bad('IBR-029', '請求期間の日付が不正です（開始が終了より後、または実在しない日付）');
  if (inv.dueDate && REAL(inv.issueDate) && inv.dueDate < inv.issueDate) bad('CHECK-DUE', '支払期日が発行日より前です', 'warning');
  if (inv.lines.length === 0) bad('IBR-016', '明細が 1 行もありません');
  // 明細
  const ids = new Set<string>();
  for (const l of inv.lines) {
    const at = `明細 ${l.id || '(ID なし)'}`;
    if (!l.id) bad('IBR-021', `${at}: 明細 ID がありません`); else if (ids.has(l.id)) bad('CHECK-LINE-ID', `${at}: 明細 ID が重複しています`, 'warning'); else ids.add(l.id);
    if (!Number.isFinite(l.quantity)) bad('IBR-022', `${at}: 数量が数値ではありません`);
    if (!l.unit) bad('IBR-023', `${at}: 単位コードがありません`);
    if (l.netAmount === undefined || !Number.isFinite(l.netAmount)) bad('IBR-024', `${at}: 明細の金額がありません`);
    if (!l.name) bad('IBR-025', `${at}: 品名がありません`);
    if (!Number.isFinite(l.unitPrice)) bad('IBR-026', `${at}: 単価がありません`);
    if (!['S', 'Z', 'E', 'G', 'O'].includes(l.category)) bad('ALIGNED-IBRP-CL-01-JP', `${at}: 税区分は S・Z・E・G・O です: ${l.category || '(なし)'}`);
    else if (l.category === 'O') { if (l.rate !== undefined) bad('ALIGNED-IBRP-O-05', `${at}: 課税対象外（O）に税率は付けません`); }
    else if (l.rate === undefined || !Number.isFinite(l.rate)) bad('ALIGNED-IBRP-050-JP', `${at}: 税率がありません`);
    else if ((l.category === 'E' || l.category === 'G') && l.rate !== 0) bad(l.category === 'E' ? 'ALIGNED-IBRP-E-05' : 'ALIGNED-IBRP-G-05', `${at}: ${l.category} の税率は 0 です`);
    else if (l.category === 'S' && l.rate === 0) bad('CHECK-S-ZERO', `${at}: S（標準）に税率 0 は付けられません（Z を使う）`, 'warning');
  }
  if (!d) return out;
  // 通貨・小数
  if (d.currencyIds.some((c) => c !== inv.currency) && !d.currencyIds.every((c) => c === inv.currency || c === inv.taxCurrency)) bad('IBR-126', '金額の通貨が請求書の通貨と一致しません');
  if (d.taxTotalCurrencies.filter((c) => c === inv.currency).length > 1) bad('ALIGNED-IBRP-053-JP', '請求書の税合計（文書の通貨）は 1 つだけです');
  if (!d.taxTotal && d.taxTotal !== 0) bad('IBR-CO-14', '税合計（TaxTotal/TaxAmount）がありません');
  for (const [k, id] of [['lineExtension', 'IBR-012'], ['taxExclusive', 'IBR-013'], ['taxInclusive', 'IBR-014'], ['payable', 'IBR-015']] as const) if (d[k] === undefined) bad(id, `合計欄がありません: ${k}`);
  if (dec(d.payable)) bad('IBR-091', '支払額の小数は 2 桁までです'); if (dec(d.taxExclusive)) bad('IBR-123', '税抜合計の小数は 2 桁までです'); if (dec(d.taxTotal)) bad('IBR-124', '税合計の小数は 2 桁までです'); if (dec(d.taxInclusive)) bad('IBR-125', '税込合計の小数は 2 桁までです');
  // 税の内訳
  const cats = new Set<string>();
  for (const s of d.subtotals) {
    const at = `税内訳 ${s.category ?? '?'}${s.rate === undefined ? '' : ` ${s.rate}%`}`;
    if (s.taxable === undefined) bad('ALIGNED-IBRP-045', `${at}: 課税対象額がありません`); if (s.tax === undefined) bad('ALIGNED-IBRP-046', `${at}: 税額がありません`); if (!s.category) bad('ALIGNED-IBRP-047', `${at}: 税区分がありません`);
    if (s.scheme !== undefined && s.scheme !== 'VAT') bad('ALIGNED-IBR-JP-03', `${at}: 税スキームは VAT です: ${s.scheme}`);
    if (s.scheme === undefined) bad('ALIGNED-IBR-JP-03', `${at}: 税スキーム（VAT）がありません`);
    if (s.tax !== undefined && !Number.isInteger(s.tax)) bad('ALIGNED-IBR-JP-06', `${at}: 円の税額は整数です（${s.tax}）`);
    if (s.category && s.tax !== undefined && s.taxable !== undefined) {
      cats.add(s.category);
      if (s.category === 'O') { if (s.tax !== 0) bad('ALIGNED-IBRP-O-09', `${at}: 課税対象外の税額は 0 です`); }
      else if (s.rate === undefined) bad('ALIGNED-IBRP-048', `${at}: 税率がありません`);
      else if (s.category === 'E' && s.tax !== 0) bad('ALIGNED-IBRP-E-09', `${at}: 非課税の税額は 0 です`);
      else if (s.category === 'G' && s.tax !== 0) bad('ALIGNED-IBRP-G-09', `${at}: 輸出の税額は 0 です`);
      else if (Math.round(s.rate) === 0 ? s.tax !== 0 : (() => { const x = (s.taxable * s.rate) / 100; return s.tax < Math.floor(x + 1e-9) || s.tax > Math.ceil(x - 1e-9); })()) bad('ALIGNED-IBRP-051-JP', `${at}: 税額 ${s.tax} は 課税対象額 ${s.taxable} × ${s.rate}% の切り捨て〜切り上げの範囲外です`);
    }
  }
  for (const [c, id] of [['E', 'ALIGNED-IBRP-E-01'], ['G', 'ALIGNED-IBRP-G-01'], ['O', 'ALIGNED-IBRP-O-01']] as const) {
    const used = inv.lines.some((l) => l.category === c) || (inv.adjustments ?? []).some((a) => a.category === c);
    const n = d.subtotals.filter((s) => s.category === c).length;
    if (used && n !== 1) bad(id, `${c} の明細があるときは、税区分 ${c} の内訳がちょうど 1 つ必要です（${n} 個）`);
  }
  // 内訳の課税対象額 = 同じ区分・税率の明細と調整の合計（EN 16931 の規則に相当。公式の JP の一覧には無いので警告）
  if (inv.lines.every((l) => l.netAmount !== undefined && Number.isFinite(l.netAmount))) {
    const t = computeTotals({ lines: inv.lines, adjustments: (inv.adjustments ?? []).filter((a) => Number.isFinite(a.amount)) });
    for (const g of t.groups) { const s = d.subtotals.find((x) => x.category === g.category && (x.rate ?? undefined) === g.rate); if (!s) bad('CHECK-BREAKDOWN', `区分 ${g.category}${g.rate === undefined ? '' : ` ${g.rate}%`} の明細があるのに、税内訳がありません`, 'warning'); else if (!eq(s.taxable, g.taxable)) bad('CHECK-BREAKDOWN', `区分 ${g.category}${g.rate === undefined ? '' : ` ${g.rate}%`} の課税対象額 ${s.taxable} が明細の合計 ${g.taxable} と違います`, 'warning'); }
  }
  // 合計
  const netSum = r2(inv.lines.reduce((s, l) => s + (l.netAmount ?? 0), 0));
  const allow = r2((inv.adjustments ?? []).filter((a) => !a.charge).reduce((s, a) => s + (a.amount || 0), 0)), charge = r2((inv.adjustments ?? []).filter((a) => a.charge).reduce((s, a) => s + (a.amount || 0), 0));
  if (d.lineExtension !== undefined && !eq(d.lineExtension, netSum)) bad('IBR-CO-10', `明細の合計 ${d.lineExtension} が各明細の合計 ${netSum} と違います`);
  if (!eq(d.allowanceTotal ?? 0, allow)) bad('IBR-CO-11', `値引きの合計 ${d.allowanceTotal ?? 0} が各値引きの合計 ${allow} と違います`);
  if (!eq(d.chargeTotal ?? 0, charge)) bad('IBR-CO-12', `追加料金の合計 ${d.chargeTotal ?? 0} が各追加料金の合計 ${charge} と違います`);
  if (d.taxExclusive !== undefined && d.lineExtension !== undefined && !eq(d.taxExclusive, r2(d.lineExtension - (d.allowanceTotal ?? 0) + (d.chargeTotal ?? 0)))) bad('IBR-CO-13', '税抜合計が 明細の合計 − 値引き + 追加料金 と合いません');
  const subTax = d.subtotals.reduce((s, x) => s + (x.tax ?? 0), 0);
  if (d.taxTotal !== undefined && !eq(d.taxTotal, subTax)) bad('IBR-CO-14', `税合計 ${d.taxTotal} が内訳の税額の合計 ${subTax} と違います`);
  if (d.taxInclusive !== undefined && d.taxExclusive !== undefined && !eq(d.taxInclusive, r2(d.taxExclusive + (d.taxTotal ?? 0)))) bad('IBR-CO-15', '税込合計が 税抜合計 + 税合計 と合いません');
  if (d.payable !== undefined && d.taxInclusive !== undefined && !eq(d.payable, r2(d.taxInclusive - (d.prepaid ?? 0) + (d.rounding ?? 0)))) bad('IBR-CO-16', '支払額が 税込合計 − 支払済み + 丸め と合いません');
  return out;
}
export const isValid = (issues: readonly Issue[]) => !issues.some((i) => i.level === 'fatal');
