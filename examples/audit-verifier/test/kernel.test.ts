import { describe, expect, it } from 'vitest';
import { aggregate, decideGate, describeFinding, runKernel, toChannels, type CaseInput, type Finding, type GateMode, type Outcome, type Overall, type Severity } from '../src/kernel/kernel';
import { loanExistence } from '../src/rules/loanExistence';
import { canonicalize } from '../src/lib/canonicalJson';
import { canonicalOrder } from '../src/normalize';
import { goodCase } from './fixtures';

const run = (c: CaseInput) => runKernel(c, loanExistence);
const f = (c: CaseInput, rule: string, scope: string) => run(c).findings.find((x) => x.ruleId === rule && x.scopeId === scope)!;
const item = (c: CaseInput, id: string) => c.items.find((i) => i.itemId === id)!;

describe('判定カーネル: 基本', () => {
  it('すべて充足なら全体結果は合格で、四系統は空', () => {
    const r = run(goodCase());
    expect(r.overall).toBe('Passed');
    expect(r.channels).toEqual({ requiredErrors: [], warnings: [], humanChecks: [], pendingInputs: [] });
    expect(r.findings.filter((x) => x.outcome !== 'Pass' && x.outcome !== 'NotApplicable')).toEqual([]);
  });

  it('結果は ルールID・対象ID の順に安定して並ぶ（入力の並び順に依存しない）', () => {
    const a = goodCase();
    const b = goodCase();
    b.items.reverse();
    for (const it of b.items) (it.evidences as unknown[]).reverse();
    expect(canonicalize(run(canonicalOrder(a)))).toBe(canonicalize(run(canonicalOrder(b))));
    // 整列しない場合でも個別結果は同じ（記録される「読んだ入力」だけが並びで変わりうる）
    expect(run(a).findings.map((x) => x.outcome)).toEqual(run(b).findings.map((x) => x.outcome));
  });

  it('確認書が無い → BL-001 必須エラー、証拠参照は空', () => {
    const c = goodCase();
    item(c, 'L2').evidences = [{ refId: 'EV-4', kind: 'contract', hash: 'sha256:dd' }];
    const x = f(c, 'BL-001', 'L2');
    expect(x.outcome).toBe('Fail');
    expect(x.reasonCode).toBe('no_confirmation');
    expect(run(c).overall).toBe('Failed');
    expect(run(c).channels.requiredErrors).toContain('BL-001@L2');
  });

  it('基準日が期末日でない確認書だけ → BL-002 不充足（時間的有効性）', () => {
    const c = goodCase();
    (item(c, 'L1').evidences as Array<Record<string, unknown>>)[0]!.balanceDate = '2030-03-30';
    expect(f(c, 'BL-002', 'L1').outcome).toBe('Fail');
    expect(f(c, 'BL-003', 'L1').outcome).toBe('NotApplicable'); // 期末日の確認書が無いので残高比較は適用外（BL-002 が指摘する）
  });

  it('残高差異 → 不充足。差異が調整表と一致すれば「人の確認要」', () => {
    const c = goodCase();
    (item(c, 'L1').evidences as Array<Record<string, unknown>>)[0]!.statedBalance = 99_000_000;
    expect(f(c, 'BL-003', 'L1').reasonCode).toBe('difference');
    expect(f(c, 'BL-003', 'L1').outcome).toBe('Fail');
    item(c, 'L1').reconciliations = [{ amount: -1_000_000, note: '未達返済' }];
    // 差異は 1,000,000（絶対値）。調整表の合計の絶対値と一致する
    expect(f(c, 'BL-003', 'L1').outcome).toBe('NeedsHuman');
    expect(run(c).overall).toBe('Hold');
  });

  it('許容差（param.toleranceYen）以内なら充足', () => {
    const c = goodCase();
    (item(c, 'L1').evidences as Array<Record<string, unknown>>)[0]!.statedBalance = 100_000_001;
    expect(f(c, 'BL-003', 'L1').outcome).toBe('Fail');
    const pkg = { ...loanExistence, params: { ...loanExistence.params, toleranceYen: 1 } };
    expect(runKernel(c, pkg).findings.find((x) => x.ruleId === 'BL-003' && x.scopeId === 'L1')!.outcome).toBe('Pass');
  });

  it('網羅性: 合計が元帳と合わない → BL-006（case スコープ）', () => {
    const c = goodCase();
    c.case.glTotal = 160_000_000;
    const x = f(c, 'BL-006', 'case');
    expect(x.outcome).toBe('Fail');
    expect(x.scopeKind).toBe('case');
  });

  it('助言ルールの不充足は警告に出るが、全体結果は変えない', () => {
    const c = goodCase();
    item(c, 'L1').contract = { validFrom: '2020-04-01', validTo: '2029-12-31' };
    const r = run(c);
    expect(r.channels.warnings).toEqual(['BL-005@L1']);
    expect(r.overall).toBe('Passed');
  });

  it('各結果は根拠（読んだ入力パス・証拠参照・修正案内・ルール文）を持つ', () => {
    const c = goodCase();
    (item(c, 'L1').evidences as Array<Record<string, unknown>>)[0]!.statedBalance = 99_000_000;
    const x = f(c, 'BL-003', 'L1');
    expect(x.reads).toContain('item.bookBalance');
    expect(x.reads).toContain('item.evidences[0].statedBalance');
    expect(x.evidenceRefs).toContain('EV-1');
    const d = describeFinding(loanExistence, x);
    expect(d.remediation).toMatch(/調整表/);
    expect(d.ruleText.join('\n')).toMatch(/difference/);
    expect(d.message).toMatch(/差異/);
  });
});

describe('手続ルート（FR-24）', () => {
  it('対象区分が未定義 → 人の確認要（合格にも不合格にもしない）', () => {
    const c = goodCase();
    c.case.materialityClass = 'Z';
    expect(f(c, 'BL-007', 'L1').reasonCode).toBe('undefined_class');
    expect(f(c, 'BL-007', 'L1').outcome).toBe('NeedsHuman');
  });
  it('手続セットが未承認 → 人の確認要', () => {
    const c = goodCase();
    c.case.materialityClass = 'B';
    expect(f(c, 'BL-007', 'L1').reasonCode).toBe('unapproved_set');
  });
  it('必要な証拠種別が足りない → 不充足', () => {
    const c = goodCase();
    item(c, 'L2').evidences = (item(c, 'L2').evidences as unknown[]).slice(0, 1) as never;
    expect(f(c, 'BL-007', 'L2').reasonCode).toBe('missing_required_kind');
  });
});

describe('未確定・欠損は合格に流れ込まない（AC-04）', () => {
  it('帳簿残高が未確定 → 残高比較は入力未確定。理由に入力パスが出る', () => {
    const c = goodCase();
    item(c, 'L1').bookBalance = { $state: 'pending', reason: '決算整理待ち' } as never;
    const x = f(c, 'BL-003', 'L1');
    expect(x.outcome).toBe('InputPending');
    expect(x.pending).toContain('item.bookBalance:pending');
    expect(run(c).overall).toBe('Hold');
    expect(f(c, 'BL-006', 'case').outcome).toBe('InputPending'); // 網羅性の合計も確定できない
  });

  it('基準日が欠損（キーなし）→ 入力未確定', () => {
    const c = goodCase();
    delete (item(c, 'L1').evidences as Array<Record<string, unknown>>)[0]!.balanceDate;
    const x = f(c, 'BL-002', 'L1');
    expect(x.outcome).toBe('InputPending');
    expect(x.pending.join()).toMatch(/balanceDate:missing/);
  });

  it('適用可否を決める入力が未確定 → 適用外にしない（完済フラグ）', () => {
    const c = goodCase();
    item(c, 'L1').bookBalance = 0;
    item(c, 'L1').repaidInPeriod = { $state: 'missing' } as never;
    const x = f(c, 'BL-001', 'L1');
    expect(x.outcome).toBe('InputPending');
    expect(x.reasonCode).toBe('applicability_unknown');
  });

  it('完済済み（残高 0 かつ完済フラグ true）は、導出された適用外', () => {
    const c = goodCase();
    item(c, 'L1').bookBalance = 0;
    item(c, 'L1').repaidInPeriod = true;
    c.case.glTotal = 50_000_000;
    item(c, 'L1').evidences = [];
    expect(f(c, 'BL-001', 'L1').outcome).toBe('NotApplicable');
    expect(f(c, 'BL-001', 'L1').reasonCode).toBe('derived_not_applicable');
  });

  it('Kleene 論理: 他の条件で結果が決まるなら unknown があっても決まる（false かつ unknown → false）', () => {
    const c = goodCase();
    // BL-005: 契約期間 or 条件。validFrom が期末日より後(true)なら validTo が未確定でも Fail が確定する
    item(c, 'L1').contract = { validFrom: '2031-01-01', validTo: { $state: 'pending' } } as never;
    expect(f(c, 'BL-005', 'L1').outcome).toBe('Fail');
    item(c, 'L1').contract = { validFrom: '2025-01-01', validTo: { $state: 'pending' } } as never;
    expect(f(c, 'BL-005', 'L1').outcome).toBe('InputPending');
  });

  it('名寄せが曖昧（正規化層が pending にする）→ 入力未確定。未登録 → 人の確認要', () => {
    const c = goodCase();
    item(c, 'L1').lenderMatch = { $state: 'pending', reason: '候補2件' } as never;
    expect(f(c, 'BL-004', 'L1').outcome).toBe('InputPending');
    item(c, 'L1').lenderMatch = { state: 'none' };
    expect(f(c, 'BL-004', 'L1').outcome).toBe('NeedsHuman');
  });

  it('参照表が欠損 → 手続ルートは入力未確定', () => {
    const c = goodCase();
    c.ref = { procedureSets: { $state: 'missing' } } as never;
    expect(f(c, 'BL-007', 'L1').outcome).toBe('InputPending');
  });
});

describe('対象外指定（FR-03 / AC-05）', () => {
  const approved = { status: 'approved', approvedBy: 'partner-1', approvalRef: 'APR-9' };
  it('承認済み＋許可ルール → 適用外（承認者を記録）', () => {
    const c = goodCase();
    item(c, 'L1').contract = { validFrom: '2020-04-01', validTo: '2029-12-31' };
    item(c, 'L1').exclusions = { 'BL-005': { approval: approved } };
    expect(f(c, 'BL-005', 'L1').outcome).toBe('NotApplicable');
    expect(f(c, 'BL-005', 'L1').reasonCode).toBe('approved_exclusion');
  });
  it('申請のみ・却下・承認者欠落は適用外にならない', () => {
    for (const approval of [{ status: 'requested' }, { status: 'rejected', approvedBy: 'x', approvalRef: 'y' }, { status: 'approved', approvedBy: '', approvalRef: 'y' }, { status: 'approved', approvedBy: 'x' }]) {
      const c = goodCase();
      item(c, 'L1').contract = { validFrom: '2020-04-01', validTo: '2029-12-31' };
      item(c, 'L1').exclusions = { 'BL-005': { approval } } as never;
      expect(f(c, 'BL-005', 'L1').outcome).toBe('Fail');
    }
  });
  it('承認状況が未確定 → 適用外にせず入力未確定', () => {
    const c = goodCase();
    item(c, 'L1').exclusions = { 'BL-005': { approval: { $state: 'pending' } } } as never;
    expect(f(c, 'BL-005', 'L1').outcome).toBe('InputPending');
  });
  it('承認済みでも、対象外を許可していないルール（excludable:false）は適用外にならない', () => {
    const c = goodCase();
    item(c, 'L2').evidences = [];
    item(c, 'L2').exclusions = { 'BL-001': { approval: approved } };
    expect(f(c, 'BL-001', 'L2').outcome).toBe('Fail');
    item(c, 'L2').exclusions = { '*': { approval: approved } };
    expect(f(c, 'BL-001', 'L2').outcome).toBe('Fail');
  });
});

describe('レビュー（FR-14）', () => {
  const high = () => { const c = goodCase(); item(c, 'L1').bookBalance = 200_000_000; (item(c, 'L1').evidences as Array<Record<string, unknown>>)[0]!.statedBalance = 200_000_000; c.case.glTotal = 250_000_000; return c; };
  it('高額なのにレビューが無い／期限超過／未承認 → 人の確認要', () => {
    const c = high();
    expect(f(c, 'BL-008', 'L1').reasonCode).toBe('no_review_task');
    item(c, 'L1').review = { tasks: [{ taskId: 'T1', status: 'answered', qualified: true, overdue: true }] };
    expect(f(c, 'BL-008', 'L1').reasonCode).toBe('review_overdue');
    item(c, 'L1').review = { tasks: [{ taskId: 'T1', status: 'answered', qualified: true, overdue: false }] };
    expect(f(c, 'BL-008', 'L1').reasonCode).toBe('review_not_approved');
    item(c, 'L1').review = { tasks: [{ taskId: 'T1', status: 'approved', qualified: false, overdue: false }] };
    expect(f(c, 'BL-008', 'L1').reasonCode).toBe('review_not_approved'); // 有資格者でない承認は承認とみなさない
    expect(run(c).overall).toBe('Hold');
  });
  it('有資格者が承認済みなら充足し、全体は合格（AC-06 の裏）', () => {
    const c = high();
    item(c, 'L1').review = { tasks: [{ taskId: 'T1', status: 'approved', qualified: true, overdue: false }] };
    expect(f(c, 'BL-008', 'L1').outcome).toBe('Pass');
    expect(run(c).overall).toBe('Passed');
  });
});

// ---- 仕様 3.1 / 3.2 の表を全組合せで検証する（AC-02） ----
const OUTCOMES: Outcome[] = ['Pass', 'Fail', 'NeedsHuman', 'InputPending', 'NotApplicable'];
const SEVERITIES: Severity[] = ['required', 'advisory'];
describe('仕様 3.1: 個別結果→四系統・全体結果の写像（全組合せ）', () => {
  const mk = (severity: Severity, outcome: Outcome): Finding => ({ ruleId: 'R', scopeKind: 'case', scopeId: 'case', severity, outcome, reasonCode: '', pending: [], reads: [], evidenceRefs: [] });
  const expectChannel: Record<string, keyof ReturnType<typeof toChannels> | null> = {
    'Pass/required': null, 'Pass/advisory': null, 'NotApplicable/required': null, 'NotApplicable/advisory': null,
    'Fail/required': 'requiredErrors', 'Fail/advisory': 'warnings', 'NeedsHuman/required': 'humanChecks', 'NeedsHuman/advisory': 'humanChecks',
    'InputPending/required': 'pendingInputs', 'InputPending/advisory': 'pendingInputs',
  };
  it.each(OUTCOMES.flatMap((o) => SEVERITIES.map((s) => [o, s] as const)))('%s × %s', (o, s) => {
    const ch = toChannels([mk(s, o)]);
    const hit = Object.entries(ch).filter(([, v]) => v.length > 0).map(([k]) => k);
    const want = expectChannel[`${o}/${s}`];
    expect(hit).toEqual(want ? [want] : []); // 排他: 高々 1 系統
  });
  it('全体結果: 必須の不充足 > 必須の確認/未確定 > 合格。助言は影響しない', () => {
    const t = (...fs: [Severity, Outcome][]): Overall => aggregate(fs.map(([s, o]) => mk(s, o)));
    expect(t()).toBe('Passed');
    expect(t(['advisory', 'Fail'], ['advisory', 'NeedsHuman'], ['advisory', 'InputPending'])).toBe('Passed');
    expect(t(['required', 'NeedsHuman'])).toBe('Hold');
    expect(t(['required', 'InputPending'])).toBe('Hold');
    expect(t(['required', 'NeedsHuman'], ['required', 'Fail'])).toBe('Failed');
    expect(t(['required', 'Pass'], ['required', 'NotApplicable'])).toBe('Passed');
  });
  it('個別結果の組合せ（2 件）を総当たりしても、全体結果は「最も重い必須結果」で決まる', () => {
    const all = OUTCOMES.flatMap((o) => SEVERITIES.map((s) => mk(s, o)));
    const rank = (x: Finding) => (x.severity !== 'required' ? 0 : x.outcome === 'Fail' ? 2 : x.outcome === 'NeedsHuman' || x.outcome === 'InputPending' ? 1 : 0);
    for (const a of all) for (const b of all) {
      const want = ['Passed', 'Hold', 'Failed'][Math.max(rank(a), rank(b))];
      expect(aggregate([a, b])).toBe(want);
      expect(aggregate([b, a])).toBe(want); // 順序非依存
    }
  });
});

describe('仕様 3.2: 提出判断の決定表（全組合せ）', () => {
  const table: Array<[Overall, GateMode, boolean, string]> = [];
  for (const o of ['Passed', 'Failed', 'Hold'] as Overall[]) for (const m of ['Soft', 'Hard'] as GateMode[]) for (const e of [false, true]) {
    const want = o === 'Passed' ? 'Allow' : m === 'Soft' ? 'AllowWithConfirmation' : e ? 'ExceptionApproved' : 'Block';
    table.push([o, m, e, want]);
  }
  it.each(table)('%s / %s / 例外=%s → %s', (o, m, e, want) => { expect(decideGate(o, m, e)).toBe(want); });
  it('例外承認は結果を書き換えない（決定は別の値で、findings は不変）', () => {
    const r = run((() => { const c = goodCase(); item(c, 'L2').evidences = []; return c; })());
    const before = canonicalize(r);
    expect(decideGate(r.overall, 'Hard', true)).toBe('ExceptionApproved');
    expect(canonicalize(r)).toBe(before);
    expect(r.overall).toBe('Failed');
  });
});
