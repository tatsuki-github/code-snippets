import { describe, expect, it } from 'vitest';
import { BrokerFeeError, rentalBrokerFee, saleBrokerFee } from './brokerFee';

describe('brokerFee', () => {
  it('売買の上限（税抜）: 200 万円以下 5%、400 万円以下 4% + 2 万円、400 万円超 3% + 6 万円', () => {
    expect(saleBrokerFee(1_000_000).excludingTax).toBe(50_000);
    expect(saleBrokerFee(2_000_000).excludingTax).toBe(100_000);
    expect(saleBrokerFee(3_000_000).excludingTax).toBe(140_000);
    expect(saleBrokerFee(4_000_000).excludingTax).toBe(180_000);
    expect(saleBrokerFee(10_000_000).excludingTax).toBe(360_000);
    expect(saleBrokerFee(30_000_000).excludingTax).toBe(960_000);
  });
  it('段階の境界で上限額が連続する（速算式と段階計算が一致）', () => {
    const tiered = (p: number) => Math.floor(Math.min(p, 2_000_000) * 0.05) + Math.floor(Math.max(0, Math.min(p, 4_000_000) - 2_000_000) * 0.04) + Math.floor(Math.max(0, p - 4_000_000) * 0.03);
    for (const p of [1, 1_999_999, 2_000_001, 3_999_999, 4_000_001, 12_345_678]) expect(Math.abs(saleBrokerFee(p).excludingTax - tiered(p)), String(p)).toBeLessThanOrEqual(1);
  });
  it('税込は税抜 × (1 + 消費税率) の 1 円未満切り捨て。税率は指定できる', () => {
    expect(saleBrokerFee(10_000_000)).toEqual({ excludingTax: 360_000, includingTax: 396_000 });
    expect(saleBrokerFee(10_000_000, { taxPercent: 8 }).includingTax).toBe(388_800);
    expect(saleBrokerFee(1_000_001, { taxPercent: 10 }).includingTax).toBe(55_000); // 50,000.05 → 50,000 × 1.1
  });
  it('低廉な空き家等（800 万円以下）の特例: 30 万円（税抜）まで。通常の上限が 30 万円を超えない範囲で引き上がる', () => {
    expect(saleBrokerFee(5_000_000, { lowCostHome: true })).toEqual({ excludingTax: 300_000, includingTax: 330_000 });
    expect(saleBrokerFee(5_000_000).excludingTax).toBe(210_000);
    expect(saleBrokerFee(8_000_000, { lowCostHome: true }).excludingTax).toBe(300_000);
    expect(() => saleBrokerFee(8_000_001, { lowCostHome: true })).toThrow('800 万円以下');
  });
  it('賃貸: 居住用は一方 0.5 か月分まで（承諾があれば 1 か月分）、事業用は合計 1 か月分の範囲で配分できる', () => {
    expect(rentalBrokerFee(100_000)).toEqual({ totalExcludingTax: 100_000, perPartyMaxExcludingTax: 50_000, perPartyMaxIncludingTax: 55_000, totalIncludingTax: 110_000 });
    expect(rentalBrokerFee(100_000, { consentToFull: true }).perPartyMaxExcludingTax).toBe(100_000);
    expect(rentalBrokerFee(100_000, { residential: false }).perPartyMaxIncludingTax).toBe(110_000);
    expect(rentalBrokerFee(99_999).perPartyMaxExcludingTax).toBe(49_999);
  });
  it('不正な金額・税率は拒否する', () => {
    expect(() => saleBrokerFee(0)).toThrow(BrokerFeeError);
    expect(() => saleBrokerFee(-1)).toThrow(BrokerFeeError);
    expect(() => saleBrokerFee(1.5)).toThrow(BrokerFeeError);
    expect(() => saleBrokerFee(1_000_000, { taxPercent: -1 })).toThrow(BrokerFeeError);
    expect(() => rentalBrokerFee(0)).toThrow(BrokerFeeError);
  });
});
