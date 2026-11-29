import { describe, expect, it } from 'vitest';
import { buildGa4Purchase } from './ga4PurchaseEvent';

const order = (over = {}) => ({
  analyticsAllowed: true, clientId: 'c.123', transactionId: 'T-1', currency: 'JPY', fractionDigits: 0,
  items: [{ id: 'sku-1', quantity: 2, unitMinor: 1000 }, { id: 'sku-2', quantity: 1, unitMinor: 500 }], ...over,
});

describe('ga4PurchaseEvent', () => {
  it('Measurement Protocol の purchase イベントを組み立てる（円は小数なし）', () => {
    expect(buildGa4Purchase(order())).toEqual({
      client_id: 'c.123',
      events: [{ name: 'purchase', params: { transaction_id: 'T-1', currency: 'JPY', value: 2500, items: [{ item_id: 'sku-1', quantity: 2, price: 1000 }, { item_id: 'sku-2', quantity: 1, price: 500 }] } }],
    });
  });
  it('小数のある通貨は最小単位から換算する（浮動小数の足し算をしない）', () => {
    const r = buildGa4Purchase(order({ currency: 'USD', fractionDigits: 2, items: [{ id: 'a', quantity: 3, unitMinor: 1999 }] }))!;
    expect(r.events[0]!.params.value).toBe(59.97);
    expect(r.events[0]!.params.items[0]!.price).toBe(19.99);
  });
  it('分析への同意が無ければ何も送らない（null）', () => {
    expect(buildGa4Purchase(order({ analyticsAllowed: false }))).toBeNull();
    expect(buildGa4Purchase(order({ analyticsAllowed: 'yes' as never }))).toBeNull();
  });
  it('不正な ID・通貨・桁数・明細の件数・数量・金額は拒否する', () => {
    for (const bad of [{ clientId: 'a b' }, { transactionId: '' }, { currency: 'jpy' }, { fractionDigits: 4 }, { fractionDigits: 1.5 }, { items: [] }])
      expect(() => buildGa4Purchase(order(bad)), JSON.stringify(bad)).toThrow(TypeError);
    expect(() => buildGa4Purchase(order({ items: [{ id: 'a', quantity: 0, unitMinor: 1 }] }))).toThrow(TypeError);
    expect(() => buildGa4Purchase(order({ items: [{ id: 'a', quantity: 1, unitMinor: -1 }] }))).toThrow(TypeError);
    expect(() => buildGa4Purchase(order({ items: Array(201).fill({ id: 'a', quantity: 1, unitMinor: 1 }) }))).toThrow(TypeError);
  });
  it('合計が安全な整数を超えたら拒否する', () => {
    expect(() => buildGa4Purchase(order({ items: [{ id: 'a', quantity: 2, unitMinor: Number.MAX_SAFE_INTEGER }] }))).toThrow(RangeError);
  });
});
