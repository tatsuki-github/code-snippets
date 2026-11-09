import { judgeDeduction, summarizeDeduction } from './invoiceDeduction';

// 国税庁の公表サイトの照会結果を返す関数（ここでは固定の例）
const registry = (digits: string) => (digits === '7000012050002' ? { registeredOn: '2023-10-01' } : null);
const ctx = { registry, smallAmount: true };

const a = judgeDeduction({ date: '2026-11-05', amount: 11000, rate: 10, invoiceNo: 'T7000012050002', documentSaved: true }, ctx);
console.log(a.basis, a.deductible); // qualified 1000
const b = judgeDeduction({ date: '2026-11-05', amount: 11000, rate: 10, documentSaved: true }, ctx);
console.log(b.basis, b.pct, b.deductible); // transitional 70 700（登録番号が無い。経過措置）
const c = judgeDeduction({ date: '2026-11-05', amount: 8800, rate: 10, documentSaved: false }, ctx);
console.log(c.basis, c.deductible); // small_amount 800（税込 1 万円未満の少額特例）
const d = judgeDeduction({ date: '2026-11-05', amount: 1200, rate: 10, kind: 'publicTransport', documentSaved: false });
console.log(d.basis, d.deductible); // book_only 109（3 万円未満の電車賃は帳簿のみ）
console.log(summarizeDeduction([a, b, c, d]).deductible);
