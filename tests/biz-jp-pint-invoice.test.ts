import { describe, expect, it } from 'vitest';
import { buildInvoice, computeTotals, isValid, parseInvoice, validateInvoice, type Invoice } from '../scripts/catalog/biz-library/jpPintInvoice';
import { XmlError } from '../scripts/catalog/biz-library/xmlLite';

const base = (): Invoice => ({
  number: 'INV-1', issueDate: '2026-11-09', dueDate: '2026-12-25', currency: 'JPY', period: { start: '2026-10-01', end: '2026-10-31' },
  seller: { name: '株式会社サンプル & Co.', endpoint: { scheme: '0221', id: 'T7000012050002' }, taxId: 'T7000012050002', street: '千代田 1-1', city: '千代田区', postalCode: '100-0001' },
  buyer: { name: '買い手商事' },
  lines: [{ id: '1', name: '保守', quantity: 10, unit: 'HUR', unitPrice: 8000, category: 'S', rate: 10 }, { id: '2', name: '弁当', quantity: 20, unit: 'C62', unitPrice: 500, category: 'S', rate: 8 }],
});
const parsed = (i: Invoice = base()) => parseInvoice(buildInvoice(i).xml);
const rules = (i: Invoice) => validateInvoice(i).map((x) => x.rule);

describe('金額の計算', () => {
  it('税率ごとの内訳・合計（80000×10% + 10000×8%）', () => {
    const t = computeTotals(base());
    expect(t.groups).toEqual([{ category: 'S', rate: 10, taxable: 80000, tax: 8000 }, { category: 'S', rate: 8, taxable: 10000, tax: 800 }]);
    expect(t).toMatchObject({ lineExtension: 90000, taxExclusive: 90000, taxTotal: 8800, taxInclusive: 98800, payable: 98800 });
  });
  it('税額は税率ごとに 1 回だけ端数処理（333×3 = 999 の 10% は 99.9）', () => {
    const lines = [1, 2, 3].map((i) => ({ id: String(i), name: 'x', quantity: 1, unit: 'C62', unitPrice: 333, category: 'S' as const, rate: 10 }));
    expect([computeTotals({ lines }, { taxRounding: 'round' }).taxTotal, computeTotals({ lines }, { taxRounding: 'floor' }).taxTotal, computeTotals({ lines }, { taxRounding: 'ceil' }).taxTotal]).toEqual([100, 99, 100]); // 各行で切り捨てると 33×3 = 99
    expect(computeTotals({ lines: [{ id: '1', name: 'x', quantity: 1, unit: 'C62', unitPrice: 5, category: 'S', rate: 10 }] }).taxTotal).toBe(1); // 0.5 は四捨五入で 1
  });
  it('値引き・追加料金・支払い済み・丸め', () => {
    const t = computeTotals({ ...base(), adjustments: [{ charge: false, amount: 1000, category: 'S', rate: 10, reason: '値引き' }, { charge: true, amount: 500, category: 'S', rate: 8 }], prepaid: 10000, rounding: -3 });
    expect(t.groups.map((g) => [g.rate, g.taxable, g.tax])).toEqual([[10, 79000, 7900], [8, 10500, 840]]);
    expect(t).toMatchObject({ allowanceTotal: 1000, chargeTotal: 500, taxExclusive: 89500, taxTotal: 8740, taxInclusive: 98240, payable: 88237 });
  });
  it('E・G・O は税額 0', () => {
    const t = computeTotals({ lines: [{ id: '1', name: 'x', quantity: 1, unit: 'C62', unitPrice: 1000, category: 'E', rate: 0 }, { id: '2', name: 'y', quantity: 1, unit: 'C62', unitPrice: 500, category: 'O' }] });
    expect(t.groups).toEqual([{ category: 'E', rate: 0, taxable: 1000, tax: 0 }, { category: 'O', taxable: 500, tax: 0 }]); expect(t.taxInclusive).toBe(1500);
  });
});

describe('作成と読み取り', () => {
  it('作った XML を読み戻せて、規則の違反が無い', () => {
    const { xml } = buildInvoice(base());
    expect(xml).toContain('urn:peppol:pint:billing-1@jp-1'); expect(xml).toContain('<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>');
    const p = parseInvoice(xml);
    expect(p).toMatchObject({ number: 'INV-1', currency: 'JPY', typeCode: '380', seller: { name: '株式会社サンプル & Co.', taxId: 'T7000012050002', endpoint: { scheme: '0221', id: 'T7000012050002' }, city: '千代田区' }, period: { start: '2026-10-01', end: '2026-10-31' } });
    expect(p.lines).toHaveLength(2); expect(p.lines[0]).toMatchObject({ id: '1', quantity: 10, unit: 'HUR', unitPrice: 8000, netAmount: 80000, category: 'S', rate: 10 });
    expect(p.declared).toMatchObject({ taxTotal: 8800, payable: 98800, subtotals: [{ taxable: 80000, tax: 8000, category: 'S', rate: 10, scheme: 'VAT' }, { taxable: 10000, tax: 800, rate: 8 }] });
    expect(validateInvoice(p)).toEqual([]);
  });
  it('値引き・追加料金・支払い済みを含めても整合する', () => {
    const i = { ...base(), adjustments: [{ charge: false, amount: 1000, category: 'S' as const, rate: 10, reason: '値引き' }, { charge: true, amount: 500, category: 'S' as const, rate: 8 }], prepaid: 10000 };
    const p = parsed(i); expect(p.adjustments).toHaveLength(2); expect(p.declared).toMatchObject({ allowanceTotal: 1000, chargeTotal: 500, prepaid: 10000, payable: 88240 }); expect(validateInvoice(p)).toEqual([]);
  });
  it('E・G・O の明細（税区分ごとに内訳 1 つ）も通る', () => {
    const i = { ...base(), lines: [...base().lines, { id: '3', name: '保険料', quantity: 1, unit: 'C62', unitPrice: 3000, category: 'E' as const, rate: 0 }, { id: '4', name: '立替', quantity: 1, unit: 'C62', unitPrice: 700, category: 'O' as const }] };
    const p = parsed(i); expect(p.declared!.subtotals.find((s) => s.category === 'O')!.rate).toBeUndefined(); expect(validateInvoice(p)).toEqual([]);
  });
  it('入力の誤りは作成で RangeError', () => {
    expect(() => buildInvoice({ ...base(), currency: 'USD' })).toThrow(RangeError);
    expect(() => buildInvoice({ ...base(), seller: { name: 'x' } })).toThrow(/T \+ 13/);
    expect(() => buildInvoice({ ...base(), seller: { name: 'x', taxId: '1234567890123' } })).toThrow(RangeError);
    expect(() => buildInvoice({ ...base(), issueDate: '2026-02-30' })).toThrow(RangeError);
    expect(() => buildInvoice({ ...base(), lines: [] })).toThrow(RangeError);
    expect(() => buildInvoice({ ...base(), lines: [{ id: '1', name: 'x', quantity: 1, unit: 'C62', unitPrice: 1, category: 'S' }] })).toThrow(/rate/);
    expect(() => buildInvoice({ ...base(), lines: [{ id: '1', name: 'x', quantity: 1, unit: 'C62', unitPrice: 1, category: 'E', rate: 10 }] })).toThrow(/rate must be 0/);
  });
  it('危険な・壊れた XML は読まない', () => {
    expect(() => parseInvoice('<!DOCTYPE a [<!ENTITY e SYSTEM "file:///etc/passwd">]><Invoice/>')).toThrow(XmlError);
    expect(() => parseInvoice('<Invoice xmlns="urn:other"/>')).toThrow(/UBL/);
    expect(() => parseInvoice('<Invoice')).toThrow(XmlError);
  });
});

describe('規則の検査(公開されている JP PINT の規則)', () => {
  it('仕様 ID・プロセス ID・種別コード', () => {
    expect(rules({ ...parsed(), specId: 'urn:peppol:pint:billing-1@xx-1' })).toContain('ALIGNED-IBRP-001-JP');
    expect(rules({ ...parsed(), specId: 'urn:fdc:peppol:jp:billing:3.0' })).not.toContain('ALIGNED-IBRP-001-JP'); // 旧 ID も可
    expect(rules({ ...parsed(), processId: 'x' })).toContain('ALIGNED-IBRP-002-JP');
    expect(rules({ ...parsed(), typeCode: '381' })).toContain('ALIGNED-IBRP-CL-02-JP');
  });
  it('売り手の税 ID: 無い・T + 13 桁でない(2023-10-01 以後)。期間が前なら形式は問わない', () => {
    const p = parsed();
    expect(rules({ ...p, seller: { ...p.seller, taxId: undefined } })).toContain('ALIGNED-IBR-JP-04');
    expect(rules({ ...p, seller: { ...p.seller, taxId: '7000012050002' } })).toContain('ALIGNED-IBR-JP-01');
    expect(rules({ ...p, seller: { ...p.seller, taxId: 'T123' } })).toContain('ALIGNED-IBR-JP-01');
    const old = { ...p, period: { start: '2023-09-01', end: '2023-09-30' }, seller: { ...p.seller, taxId: 'X-1' } };
    expect(rules(old)).not.toContain('ALIGNED-IBR-JP-01'); expect(rules(old)).not.toContain('ALIGNED-IBR-JP-04');
  });
  it('請求期間か明細の期間が必要', () => {
    const p = parsed(); const { period, ...noPeriod } = p; void period;
    expect(rules(noPeriod as Invoice)).toContain('ALIGNED-IBRP-052');
    expect(rules({ ...noPeriod, lines: p.lines.map((l) => ({ ...l, period: { start: '2026-10-01', end: '2026-10-31' } })) } as Invoice)).not.toContain('ALIGNED-IBRP-052');
    expect(rules({ ...p, period: { start: '2026-11-01', end: '2026-10-01' } })).toContain('IBR-029');
  });
  it('通貨は JPY、金額の通貨も請求書の通貨に合わせる', () => {
    expect(rules({ ...parsed(), currency: 'USD' })).toContain('IBR-126');
    expect(rules(parseInvoice(buildInvoice(base()).xml.replace('currencyID="JPY"', 'currencyID="USD"')))).toContain('IBR-126');
    expect(rules({ ...parsed(), taxCurrency: 'USD' })).toContain('ALIGNED-IBR-JP-05');
  });
  it('税額は「課税対象額 × 税率」の切り捨て〜切り上げの範囲の整数(ALIGNED-IBRP-051-JP)', () => {
    const lines = [1, 2, 3].map((i) => ({ id: String(i), name: 'x', quantity: 1, unit: 'C62', unitPrice: 333, category: 'S' as const, rate: 10 }));
    const mk = (tax: number) => { const p = parsed({ ...base(), lines }); p.declared!.subtotals[0]!.tax = tax; p.declared!.taxTotal = tax; p.declared!.taxInclusive = 999 + tax; p.declared!.payable = 999 + tax; return validateInvoice(p).map((x) => x.rule); };
    expect(mk(99)).toEqual([]); expect(mk(100)).toEqual([]); // 99.9 → 99 も 100 も可
    expect(mk(98)).toContain('ALIGNED-IBRP-051-JP'); expect(mk(101)).toContain('ALIGNED-IBRP-051-JP');
    const exact = parsed(); exact.declared!.subtotals[0]!.tax = 7999; expect(rules(exact)).toContain('ALIGNED-IBRP-051-JP'); // 80000×10% はちょうど 8000
  });
  it('円の税額は整数、小数は 2 桁まで', () => {
    const p = parsed(); p.declared!.subtotals[0]!.tax = 8000.5; p.declared!.taxTotal = 8800.5;
    expect(rules(p)).toEqual(expect.arrayContaining(['ALIGNED-IBR-JP-06', 'ALIGNED-IBRP-051-JP']));
    p.declared!.taxTotal = 8800.123; expect(rules(p)).toContain('IBR-124');
  });
  it('税区分・税率の組み合わせ(E・G は 0、O は税率なし・税額 0)', () => {
    const p = parsed({ ...base(), lines: [{ id: '1', name: 'x', quantity: 1, unit: 'C62', unitPrice: 1000, category: 'E', rate: 0 }, { id: '2', name: 'y', quantity: 1, unit: 'C62', unitPrice: 500, category: 'O' }] });
    expect(validateInvoice(p)).toEqual([]);
    expect(rules({ ...p, lines: [{ ...p.lines[0]!, rate: 10 }, p.lines[1]!] })).toContain('ALIGNED-IBRP-E-05');
    expect(rules({ ...p, lines: [p.lines[0]!, { ...p.lines[1]!, rate: 10 }] })).toContain('ALIGNED-IBRP-O-05');
    expect(rules({ ...p, lines: [{ ...p.lines[0]!, category: 'G' as const, rate: 8 }, p.lines[1]!] })).toContain('ALIGNED-IBRP-G-05');
    expect(rules({ ...p, lines: [{ ...p.lines[0]!, category: 'Q' as never }, p.lines[1]!] })).toContain('ALIGNED-IBRP-CL-01-JP');
    expect(rules({ ...p, lines: [{ ...p.lines[0]!, category: 'S' as const, rate: undefined }, p.lines[1]!] })).toContain('ALIGNED-IBRP-050-JP');
    const e = parsed({ ...base(), lines: [{ id: '1', name: 'x', quantity: 1, unit: 'C62', unitPrice: 1000, category: 'E', rate: 0 }] }); e.declared!.subtotals[0]!.tax = 100; expect(rules(e)).toContain('ALIGNED-IBRP-E-09');
    const o = parsed({ ...base(), lines: [{ id: '1', name: 'x', quantity: 1, unit: 'C62', unitPrice: 1000, category: 'O' }] }); o.declared!.subtotals[0]!.tax = 100; expect(rules(o)).toContain('ALIGNED-IBRP-O-09');
  });
  it('E・G・O の内訳はちょうど 1 つ', () => {
    const p = parsed({ ...base(), lines: [{ id: '1', name: 'x', quantity: 1, unit: 'C62', unitPrice: 1000, category: 'E', rate: 0 }] });
    p.declared!.subtotals.push({ ...p.declared!.subtotals[0]! }); expect(rules(p)).toContain('ALIGNED-IBRP-E-01');
    p.declared!.subtotals = []; expect(rules(p)).toContain('ALIGNED-IBRP-E-01');
  });
  it('合計の整合(IBR-CO-10〜16)', () => {
    const t = (f: (d: NonNullable<Invoice['declared']>) => void) => { const p = parsed(); f(p.declared!); return rules(p); };
    expect(t((d) => { d.lineExtension = 91000; })).toContain('IBR-CO-10');
    expect(t((d) => { d.taxExclusive = 91000; })).toContain('IBR-CO-13');
    expect(t((d) => { d.taxTotal = 9000; })).toContain('IBR-CO-14');
    expect(t((d) => { d.taxInclusive = 100000; })).toContain('IBR-CO-15');
    expect(t((d) => { d.payable = 98000; })).toContain('IBR-CO-16');
    expect(t((d) => { d.allowanceTotal = 100; })).toContain('IBR-CO-11');
    expect(t((d) => { d.chargeTotal = 100; })).toContain('IBR-CO-12');
    expect(t((d) => { d.payable = undefined; })).toContain('IBR-015');
  });
  it('明細の必須項目と、内訳の課税対象額が明細の合計と合わない場合', () => {
    const p = parsed(); const bad = { ...p, lines: [{ ...p.lines[0]!, name: '', unit: '', netAmount: undefined }, p.lines[1]!] };
    expect(rules(bad)).toEqual(expect.arrayContaining(['IBR-023', 'IBR-024', 'IBR-025']));
    const q = parsed(); q.declared!.subtotals[0]!.taxable = 70000; expect(validateInvoice(q).find((x) => x.rule === 'CHECK-BREAKDOWN')).toMatchObject({ level: 'warning' });
    expect(rules({ ...p, lines: [] })).toContain('IBR-016');
  });
  it('電子アドレスは 0188(法人番号)か 0221(T + 13 桁)。違えば警告', () => {
    const p = parsed(); const w = (e: { scheme: string; id: string }) => validateInvoice({ ...p, seller: { ...p.seller, endpoint: e } }).filter((x) => x.rule === 'CHECK-EAS').map((x) => x.level);
    expect(w({ scheme: '0188', id: '7000012050002' })).toEqual([]); expect(w({ scheme: '0188', id: 'T7000012050002' })).toEqual(['warning']); expect(w({ scheme: '0009', id: 'x' })).toEqual(['warning']);
    expect(isValid(validateInvoice({ ...p, seller: { ...p.seller, endpoint: { scheme: '0009', id: 'x' } } }))).toBe(true); // 警告だけなら有効
    expect(isValid(validateInvoice({ ...p, typeCode: '381' }))).toBe(false);
  });
});
