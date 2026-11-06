import { and, eq, lit, ref } from './ruleExpr';
import { checkCompatibility, lintPackage, packageHash, packageShapeIssues, selectPackage, signPackage, verifySignature, type PackageLike } from './rulePackage';

const v1: PackageLike = {
  id: 'loan-check', version: '1.0.0', effectiveFrom: '2029-04-01', params: { toleranceYen: 0 },
  rules: [{ id: 'BL-001', title: '確認書がある', severity: 'required', scope: 'item', decide: [{ id: 'none', when: eq(ref('item.confirmations'), lit(0)), outcome: 'Fail', message: '確認書がありません' }], remediation: '確認書を依頼する' }],
};
console.log(packageShapeIssues(v1), lintPackage(v1)); // [] []（外部から来た JSON は、まず形→次に lint の順で検査する）

// 署名: ハッシュを HMAC で署名し、実行前に必ず検証する（署名鍵は DB と別の場所に置く）
const KEY = 'a-long-random-signing-key-of-32-chars-or-more';
const hash = packageHash(v1);
const sig = signPackage(KEY, hash);
console.log(verifySignature(KEY, hash, sig)); // true

// 版の互換性: 意味の変更は patch 上げ不可・適用開始日は直前の版より後
const v2: PackageLike = { ...v1, version: '1.0.1', rules: [{ ...v1.rules[0]!, severity: 'advisory' }] };
console.log(checkCompatibility({ pkg: v1 }, v2)); // { ok: false, reason: '意味の変更は patch ではなく minor 以上…' }

// 基準日に有効な版を選ぶ
console.log(selectPackage([{ version: '1.0.0', effective_from: '2029-04-01' }, { version: '1.1.0', effective_from: '2030-05-01' }], '2030-03-31')); // 1.0.0
void and;
