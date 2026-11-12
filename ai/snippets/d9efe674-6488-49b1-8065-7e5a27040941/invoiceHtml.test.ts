import { describe, expect, it } from 'vitest';
import { checkQualifiedInvoice, formatJpDate, formatYen, InvoiceError, lineAmount, renderInvoice, type InvoiceInput } from './invoiceHtml';

const base: InvoiceInput = {
  number: 'INV-1',
  issueDate: '2026-04-30',
  dueDate: '2026-05-31',
  seller: { name: '株式会社サンプル', registrationNumber: 'T1234567890123', address: '熊本市\n中央区' },
  buyer: { name: '山田商事' },
  items: [
    { description: '保守', quantity: 1, unitPrice: 9999, rate: 10 },
    { description: '開発', quantity: 1.5, unit: '時間', unitPrice: 3333, rate: 10 },
    { description: 'お茶', quantity: 3, unitPrice: 111, rate: 8 },
    { description: '値引き', quantity: 1, unitPrice: -500, rate: 10 },
  ],
};

describe('invoiceHtml', () => {
  it('税率ごとに 1 回だけ端数処理し、合計と表示が一致する', () => {
    const { summary, lines, html, missing } = renderInvoice(base);
    expect(lines.map((l) => l.amount)).toEqual([9999, 4999, 333, -500]); // 1.5 × 3333 = 4999.5 → 切り捨て
    // 10%: 14498 → 税 1449（明細ごとの 999 + 499 - 50 = 1448 とは違う）。8%: 333 → 税 26
    expect(summary.byRate).toEqual([{ rate: 10, subtotal: 14498, tax: 1449, total: 15947 }, { rate: 8, subtotal: 333, tax: 26, total: 359 }]);
    expect(summary.total).toBe(16306);
    expect(missing).toEqual([]);
    expect(html).toContain('<strong>¥16,306</strong>');
    expect(html).toContain('10% 対象（税抜）</th><td class="n">¥14,498');
    expect(html).toContain('消費税（8%）</th><td class="n">¥26');
    expect(html).toContain('お茶 ※');
    expect(html).toContain('※ は軽減税率の対象です');
    expect(html).toContain('登録番号: T1234567890123');
    expect(html).toContain('-¥500');
    expect(html).toContain('1.5 時間');
    expect(html).toContain('お支払期限: 2026年5月31日');
    expect(html).toContain('熊本市<br>中央区');
  });

  it('税込入力・端数処理の指定・帳票の種類', () => {
    const r = renderInvoice({ ...base, kind: 'quote', priceMode: 'inclusive', rounding: 'round', items: [{ description: 'a', quantity: 1, unitPrice: 1100, rate: 10 }, { description: 'b', quantity: 1, unitPrice: 1080, rate: 8, reduced: false }] });
    expect(r.summary).toMatchObject({ subtotal: 2000, tax: 180, total: 2180 });
    expect(r.html).toContain('<h1>御見積書</h1>');
    expect(r.html).toContain('有効期限');
    expect(r.html).toContain('内 消費税（10%）');
    expect(r.html).not.toContain('※');
    expect(renderInvoice({ ...base, lineRounding: 'round' }).lines[1]!.amount).toBe(5000);
    expect(renderInvoice({ ...base, kind: 'receipt', bank: { bankName: 'x銀行', branch: 'y', accountType: '普通', accountNumber: '1', holder: 'z' } }).html).not.toContain('お振込先');
    expect(renderInvoice({ ...base, bank: { bankName: 'x銀行', branch: 'y', accountType: '普通', accountNumber: '1', holder: 'z' } }).html).toContain('お振込先');
  });

  it('入力値をエスケープし、外部のファイルやスクリプトを含まない', () => {
    const evil = '<script>alert(1)</script><img src=x onerror=alert(1)>"\'&';
    const { html } = renderInvoice({ ...base, number: evil, subject: evil, notes: evil, buyer: { name: evil, address: evil }, seller: { ...base.seller, name: evil, email: evil }, items: [{ description: evil, quantity: 1, unit: evil, unitPrice: 1, rate: 10 }], bank: { bankName: evil, branch: evil, accountType: '普通', accountNumber: evil, holder: evil } });
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    // 出力に現れるタグと属性が、決めたものだけであること（入力からタグや属性が増えていない）
    const tags = new Set([...html.matchAll(/<\/?([a-zA-Z0-9]+)/g)].map((m) => m[1]!.toLowerCase()));
    expect([...tags].sort()).toEqual(['body', 'br', 'div', 'h1', 'h2', 'head', 'html', 'meta', 'p', 'span', 'strong', 'style', 'table', 'tbody', 'td', 'th', 'thead', 'title', 'tr']);
    const attributes = new Set([...html.matchAll(/<[a-zA-Z0-9]+((?:\s+[a-z-]+="[^"]*")*)\s*>/g)].flatMap((m) => [...m[1]!.matchAll(/\s([a-z-]+)="/g)].map((x) => x[1]!)));
    expect([...attributes].sort()).toEqual(['charset', 'class', 'content', 'lang', 'name']);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(/<style>[^<]*<\/style>/.exec(html)![0]).not.toMatch(/url\(|@import/); // 外部のフォントや画像を読み込まない
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<html lang="ja">');
    expect(html).toContain('@page{size:A4');
  });

  it('適格請求書の記載事項の不足を返す', () => {
    expect(checkQualifiedInvoice({ ...base, seller: { name: '個人' } })).toEqual(['発行者の登録番号（T + 13 桁）']);
    expect(checkQualifiedInvoice({ ...base, seller: { name: ' ', registrationNumber: 'T123' }, buyer: { name: '' }, items: [{ description: ' ', quantity: 1, unitPrice: 1, rate: 10 }] })).toEqual(['発行者の氏名または名称', '発行者の登録番号（T + 13 桁）', '交付を受ける事業者の氏名または名称', '取引の内容']);
    expect(renderInvoice({ ...base, seller: { name: '個人' } }).missing).toHaveLength(1); // 不足していても帳票は作れる（免税事業者の請求書）
  });

  it('不正な入力は例外にする', () => {
    const bad = (patch: Partial<InvoiceInput>) => () => renderInvoice({ ...base, ...patch });
    for (const patch of [{ number: ' ' }, { issueDate: '2026-02-30' }, { issueDate: '2026/04/30' }, { dueDate: 'soon' }, { items: [] }, { kind: 'memo' as never }]) expect(bad(patch)).toThrow(InvoiceError);
    const item = (i: object) => bad({ items: [{ description: 'x', quantity: 1, unitPrice: 100, rate: 10, ...i }] });
    for (const i of [{ quantity: NaN }, { quantity: 1.2345 }, { unitPrice: 10.5 }, { unitPrice: Number.MAX_SAFE_INTEGER, quantity: 999 }, { rate: 10.5 }, { rate: -1 }, { date: '2026-13-01' }]) expect(item(i)).toThrow(InvoiceError);
  });

  it('補助関数', () => {
    expect([formatYen(0), formatYen(1234567), formatYen(-1500)]).toEqual(['¥0', '¥1,234,567', '-¥1,500']);
    expect([formatJpDate('2026-04-01'), formatJpDate('2026年4月分')]).toEqual(['2026年4月1日', '2026年4月分']);
    expect(lineAmount({ description: 'x', quantity: 0.333, unitPrice: 1000, rate: 10 })).toBe(333);
    expect(lineAmount({ description: 'x', quantity: 2, unitPrice: -150, rate: 10 })).toBe(-300);
  });
});
