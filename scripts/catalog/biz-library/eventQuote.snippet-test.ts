import { describe, expect, it } from "vitest";
import {
  QuoteError,
  buildQuote,
  quoteRange,
  type QuoteInput,
} from "./eventQuote";

const base: QuoteInput = {
  people: 60,
  serviceChargeRate: 0.1,
  depositRate: 0.3,
  lines: [
    { name: "会場使用料", kind: "fixed", unitPrice: 300000 },
    { name: "料理", kind: "perPerson", unitPrice: 12000, minPeople: 50 },
    {
      name: "引出物",
      kind: "perPerson",
      unitPrice: 4000,
      serviceChargeable: false,
    },
    { name: "装花", kind: "perUnit", unitPrice: 15000, quantity: 8 },
    { name: "郵送費", kind: "fixed", unitPrice: 5000, taxFree: true },
  ],
};

describe("eventQuote", () => {
  it("固定・1 人あたり・数量×単価を積み上げ、サービス料（対象のみ）→ 消費税（非課税を除く）", () => {
    const q = buildQuote(base);
    expect(q.lines.map((l) => l.amount)).toEqual([
      300000, 720000, 240000, 120000, 5000,
    ]);
    expect(q.subtotal).toBe(1385000);
    // サービス料の対象: 会場 + 料理 + 装花 = 1,140,000 → 10% = 114,000（引出物と非課税は対象外）
    expect(q.serviceCharge).toBe(114000);
    expect(q.taxableAmount).toBe(1380000 + 114000);
    expect(q.tax).toBe(149400);
    expect(q.total).toBe(1494000 + 149400 + 5000);
    expect(q.deposit).toBe(Math.floor(q.total * 0.3));
    expect(q.deposit + q.balance).toBe(q.total);
  });
  it("最低保証人数: 人数が少なくても保証人数分を請求し、注記する", () => {
    const q = buildQuote({ ...base, people: 40 });
    expect(q.lines[1]).toEqual({
      name: "料理",
      amount: 600000,
      note: "最低保証 50 名",
    });
    expect(q.lines[2]!.amount).toBe(160000); // 保証の無い項目は実人数
  });
  it("値引きは課税の小計から引き、サービス料の対象も按分して減る", () => {
    const q = buildQuote({ ...base, discount: 138000 });
    // 課税小計 1,380,000 → 値引き 10% 分。サービス料の対象 1,140,000 × 0.9 = 1,026,000 → 102,600
    expect(q.serviceCharge).toBe(102600);
    expect(q.taxableAmount).toBe(1380000 - 138000 + 102600);
    expect(() => buildQuote({ ...base, discount: 2_000_000 })).toThrow(
      "値引き",
    );
  });
  it("人数の幅で総額の範囲を出す", () => {
    const r = quoteRange(base, 0.1);
    expect(r.low.lines[2]!.amount).toBe(4000 * 54);
    expect(r.high.lines[2]!.amount).toBe(4000 * 66);
    expect(r.high.total).toBeGreaterThan(r.low.total);
  });
  it("不正な入力は拒否する", () => {
    expect(() => buildQuote({ ...base, people: -1 })).toThrow(QuoteError);
    expect(() => buildQuote({ ...base, depositRate: 2 })).toThrow(QuoteError);
    expect(() =>
      buildQuote({
        ...base,
        lines: [{ name: "x", kind: "perUnit", unitPrice: 1 }],
      }),
    ).toThrow("数量");
    expect(() =>
      buildQuote({
        ...base,
        lines: [{ name: "x", kind: "fixed", unitPrice: -1 }],
      }),
    ).toThrow(QuoteError);
    expect(() => quoteRange(base, 1)).toThrow(QuoteError);
  });
});
