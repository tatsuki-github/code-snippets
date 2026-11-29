import { searchLedger, type LedgerRecord } from "./ledgerSearch";

const records: LedgerRecord[] = [
  {
    id: "inv-1",
    date: "2026-04-10",
    amount: 110000,
    counterparty: "株式会社サンプル商事",
  },
  {
    id: "inv-2",
    date: "2026-05-02",
    amount: 55000,
    counterparty: "サンプル商事（株）",
  },
  { id: "inv-3", date: "2026-05-20", amount: 8800, counterparty: "テスト工業" },
];
// 取引年月日の範囲 × 取引金額の範囲 × 取引先（2 項目以上の組み合わせを必須にする）
const hits = searchLedger(
  records,
  {
    dateFrom: "2026-04-01",
    dateTo: "2026-05-31",
    amountMin: 50000,
    counterparty: "ｻﾝﾌﾟﾙ商事",
  },
  2,
);
console.log(hits.map((r) => r.id)); // [ 'inv-1', 'inv-2' ]
