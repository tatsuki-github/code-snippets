import { abs, and, any, eq, evaluate, exprToText, le, lit, ref, sub, type Scope } from './ruleExpr';

// 「期末日の確認書が 1 件以上あり、帳簿残高との差が 1 円以内」
const rule = and(any(ref('item.evidences'), 'e', eq(ref('$e.balanceDate'), ref('case.periodEnd'))), le(abs(sub(ref('item.book'), ref('item.stated'))), lit(1)));
console.log(exprToText(rule)); // 人が読める形（ルール定義書・根拠表示に使う）

const scope = (item: object): Scope => ({ roots: { case: { periodEnd: '2030-03-31' }, item: item as never }, vars: {}, reads: new Set() });
console.log(evaluate(rule, scope({ evidences: [{ balanceDate: '2030-03-31' }], book: 100, stated: 100 }))); // { known: true, v: true }

// 値が「未確定／欠損」なら unknown。true/false に丸めない（理由として入力パスが付く）
console.log(evaluate(rule, scope({ evidences: [{ balanceDate: '2030-03-31' }], book: { $state: 'pending' }, stated: 100 })));
// → { known: false, pending: ['item.book:pending'] }

// false が確定していれば、他が unknown でも false（Kleene の論理積）。逆に true が確定していれば論理和は true
console.log(evaluate(and(eq(lit(1), lit(2)), eq(ref('item.x'), lit(1))), scope({ x: { $state: 'missing' } }))); // { known: true, v: false }
