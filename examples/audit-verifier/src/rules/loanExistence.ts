import type { RulePackage } from '../kernel/kernel';
import { abs, and, any, count, eq, get, gt, hasKey, len, lit, lt, ne, not, or, ref, sub, sum } from '../lib/ruleExpr';

/**
 * 模擬ルール: 借入金の実在性・網羅性（形式要件のみ）。
 * 実際のルールは NDA 後に開示されるため、ここでは RFP の機能要件（FR-22 名寄せ／FR-23 時間的有効性／FR-24 手続ルート など）を
 * 一通り通せる“それらしい”ルールを置いている。監査基準の解釈を表すものではない。
 */
const isConfirmation = (v: string) => eq(ref(`$${v}.kind`), lit('bank_confirmation'));
const atPeriodEnd = (v: string) => and(isConfirmation(v), eq(ref(`$${v}.balanceDate`), ref('case.periodEnd')));
const statedAtEnd = sum(ref('item.evidences'), 'e', ref('$e.statedBalance'), atPeriodEnd('e'));
const difference = abs(sub(statedAtEnd, ref('item.bookBalance')));

export const loanExistence: RulePackage = {
  id: 'loan-existence-completeness',
  version: '1.0.0',
  effectiveFrom: '2029-04-01',
  params: { toleranceYen: 0, highValueYen: 100_000_000 },
  rules: [
    {
      id: 'BL-001', title: '借入先ごとに残高確認書がある', severity: 'required', scope: 'item', excludable: false,
      // 期中に完済済み（残高 0 かつ完済フラグ）の借入先は確認書を求めない。完済フラグが未確定なら適用外にしない
      applies: not(and(eq(ref('item.bookBalance'), lit(0)), eq(ref('item.repaidInPeriod'), lit(true)))),
      decide: [{ id: 'no_confirmation', when: eq(count(ref('item.evidences'), 'e', isConfirmation('e')), lit(0)), outcome: 'Fail', message: '残高確認書の証拠がありません' }],
      remediation: '借入先に残高確認書を依頼し、証拠参照（refId・ハッシュ）を登録してください',
    },
    {
      id: 'BL-002', title: '確認書の残高基準日が期末日と一致する', severity: 'required', scope: 'item', excludable: false,
      applies: gt(count(ref('item.evidences'), 'e', isConfirmation('e')), lit(0)),
      decide: [{ id: 'stale_date', when: not(any(ref('item.evidences'), 'e', atPeriodEnd('e'))), outcome: 'Fail', message: '期末日を基準日とする確認書がありません' }],
      remediation: '期末日（case.periodEnd）時点の残高が記載された確認書を入手してください',
    },
    {
      id: 'BL-003', title: '確認書残高と帳簿残高が一致する', severity: 'required', scope: 'item', excludable: false,
      applies: any(ref('item.evidences'), 'e', atPeriodEnd('e')),
      decide: [
        // 差異が調整表（未達取引など）の合計と一致するなら、不充足ではなく「人の確認」に回す
        { id: 'reconciled_difference', when: and(gt(difference, ref('param.toleranceYen')), eq(difference, abs(sum(ref('item.reconciliations'), 'r', ref('$r.amount'))))), outcome: 'NeedsHuman', message: '差異は調整表と一致しています。内容の妥当性を人が確認してください' },
        { id: 'difference', when: gt(difference, ref('param.toleranceYen')), outcome: 'Fail', message: '確認書残高と帳簿残高に差異があります' },
      ],
      remediation: '差異の原因を調整表（item.reconciliations）に登録するか、帳簿または確認書を見直してください',
    },
    {
      id: 'BL-004', title: '借入先が承認済みマスタと一意に照合できる', severity: 'required', scope: 'item', excludable: false,
      // 曖昧（複数候補）は正規化層で lenderMatch を pending にするため、ここには来ず入力未確定になる
      decide: [{ id: 'not_in_master', when: eq(ref('item.lenderMatch.state'), lit('none')), outcome: 'NeedsHuman', message: '承認済みマスタに該当する借入先がありません。新規登録の可否を人が判断してください' }],
      remediation: '借入先マスタの登録申請、または名称表記の確認を行ってください',
    },
    {
      id: 'BL-005', title: '契約期間が期末日を含む', severity: 'advisory', scope: 'item', excludable: true,
      applies: ne(ref('item.kind'), lit('overdraft')),
      decide: [{ id: 'contract_not_covering', when: or(gt(ref('item.contract.validFrom'), ref('case.periodEnd')), lt(ref('item.contract.validTo'), ref('case.periodEnd'))), outcome: 'Fail', message: '契約期間が期末日を含んでいません' }],
      remediation: '契約書の更新・変更覚書を確認してください',
    },
    {
      id: 'BL-006', title: '帳簿の借入先残高の合計が総勘定元帳と一致する（網羅性）', severity: 'required', scope: 'case', excludable: false,
      decide: [{ id: 'gl_mismatch', when: gt(abs(sub(ref('case.glTotal'), sum(ref('items'), 'i', ref('$i.bookBalance')))), ref('param.toleranceYen')), outcome: 'Fail', message: '借入先別残高の合計が総勘定元帳残高と一致しません（借入先の漏れの可能性）' }],
      remediation: '総勘定元帳に存在し借入先一覧にない借入先がないか確認してください',
    },
    {
      id: 'BL-007', title: '対象区分に応じた手続セットが承認済みで、必要な証拠が揃う', severity: 'required', scope: 'item', excludable: false,
      decide: [
        { id: 'undefined_class', when: not(hasKey(ref('ref.procedureSets'), ref('case.materialityClass'))), outcome: 'NeedsHuman', message: '対象区分に対応する手続セットが未定義です' },
        { id: 'unapproved_set', when: not(eq(get(get(ref('ref.procedureSets'), ref('case.materialityClass')), lit('approved')), lit(true))), outcome: 'NeedsHuman', message: '手続セットが未承認です' },
        { id: 'missing_required_kind', when: any(get(get(ref('ref.procedureSets'), ref('case.materialityClass')), lit('requiredKinds')), 'k', eq(count(ref('item.evidences'), 'e', eq(ref('$e.kind'), ref('$k'))), lit(0))), outcome: 'Fail', message: '手続セットが求める証拠の種類が不足しています' },
      ],
      remediation: '手続セットの承認状況と、必要な証拠種別（確認書・契約書など）を確認してください',
    },
    {
      id: 'BL-008', title: '高額・関連当事者の借入先は有資格者のレビューが完了している', severity: 'required', scope: 'item', excludable: false,
      applies: or(gt(ref('item.bookBalance'), ref('param.highValueYen')), eq(ref('item.relatedParty'), lit(true))),
      decide: [
        { id: 'no_review_task', when: eq(len(ref('item.review.tasks')), lit(0)), outcome: 'NeedsHuman', message: 'レビュータスクがありません' },
        { id: 'review_overdue', when: any(ref('item.review.tasks'), 't', eq(ref('$t.overdue'), lit(true))), outcome: 'NeedsHuman', message: 'レビューが期限を超過しています' },
        { id: 'review_not_approved', when: not(any(ref('item.review.tasks'), 't', and(eq(ref('$t.status'), lit('approved')), eq(ref('$t.qualified'), lit(true))))), outcome: 'NeedsHuman', message: '有資格者による承認済みのレビューがありません' },
      ],
      remediation: '有資格者へレビューを依頼し、回答・承認を記録してください',
    },
  ],
};
