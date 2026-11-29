import { describe, expect, it } from "vitest";
import {
  LedgerSearchError,
  countConditions,
  normalizeName,
  searchLedger,
  validateQuery,
  type LedgerRecord,
} from "./ledgerSearch";

const records: LedgerRecord[] = [
  {
    id: "a",
    date: "2026-04-10",
    amount: 110000,
    counterparty: "株式会社サンプル商事",
  },
  {
    id: "b",
    date: "2026-05-02",
    amount: 55000,
    counterparty: "サンプル商事（株）",
  },
  { id: "c", date: "2026-05-20", amount: 8800, counterparty: "テスト工業" },
  {
    id: "d",
    date: "2026-05-02",
    amount: 1000,
    counterparty: "ＡＢＣ　Ｔｒａｄｉｎｇ",
  },
];
const ids = (q: Parameters<typeof searchLedger>[1], min = 1) =>
  searchLedger(records, q, min).map((r) => r.id);

describe("ledgerSearch", () => {
  it("日付の範囲（両端を含む）で絞る", () => {
    expect(ids({ dateFrom: "2026-05-02", dateTo: "2026-05-20" })).toEqual([
      "d",
      "b",
      "c",
    ]);
    expect(ids({ dateFrom: "2026-05-21" })).toEqual([]);
  });
  it("金額の範囲（両端を含む）で絞る", () => {
    expect(ids({ amountMin: 8800, amountMax: 55000 })).toEqual(["b", "c"]);
  });
  it("取引先は全角半角・大文字小文字・空白・株式会社の違いを吸収して部分一致", () => {
    expect(ids({ counterparty: "ｻﾝﾌﾟﾙ商事" })).toEqual(["a", "b"]);
    expect(ids({ counterparty: "abc trading" })).toEqual(["d"]);
    expect(normalizeName("㈱ サンプル")).toBe("サンプル");
  });
  it("複数の項目はすべて満たすものだけ（AND）", () => {
    expect(
      ids(
        {
          dateFrom: "2026-05-01",
          counterparty: "サンプル商事",
          amountMin: 50000,
        },
        3,
      ),
    ).toEqual(["b"]);
  });
  it("項目数の下限を指定でき、満たさなければ拒否する", () => {
    expect(
      countConditions({
        dateFrom: "2026-01-01",
        dateTo: "2026-02-01",
        counterparty: " ",
      }),
    ).toBe(1);
    expect(() => searchLedger(records, { amountMin: 1 }, 2)).toThrow(
      LedgerSearchError,
    );
    expect(() => searchLedger(records, {}, 1)).toThrow(LedgerSearchError);
  });
  it("不正な日付・範囲の逆転・数値でない金額は拒否する", () => {
    expect(() => validateQuery({ dateFrom: "2026-02-30" })).toThrow(
      "実在しない",
    );
    expect(() => validateQuery({ dateFrom: "2026/01/01" })).toThrow(
      "YYYY-MM-DD",
    );
    expect(() =>
      validateQuery({ dateFrom: "2026-06-01", dateTo: "2026-05-01" }),
    ).toThrow("後");
    expect(() => validateQuery({ amountMin: 10, amountMax: 5 })).toThrow(
      "大きい",
    );
    expect(() => validateQuery({ amountMin: NaN })).toThrow("数値");
  });
  it("入力の配列は変更しない", () => {
    const copy = JSON.stringify(records);
    searchLedger(records, { amountMin: 0 });
    expect(JSON.stringify(records)).toBe(copy);
  });
});
