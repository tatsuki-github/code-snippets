import { describe, expect, it } from 'vitest';
import { canonicalOrder, cellBool, cellDate, cellYen, lenderKey, matchLender, normalizeCase } from '../src/normalize';
import { validateCaseInput } from '../src/schema';
import { hashOf } from '../src/lib/canonicalJson';
import { MASTER, PROCEDURES, rawCase } from './helpers';
import { goodCase } from './fixtures';

const ctx = () => ({ issues: [] as Array<{ path: string; message: string }> });
const nc = { asOf: '2030-04-10', master: MASTER, procedureSets: PROCEDURES };

describe('セルの正規化', () => {
  it.each([
    ['1,000円', 1000], ['¥1,000', 1000], ['￥１，０００', 1000], ['△500', -500], ['▲1,500円', -1500], ['(2,000)', -2000], ['-30', -30], [1234, 1234], ['0', 0], [' 12 ', 12],
  ])('金額 %s → %s', (input, want) => { const c = ctx(); expect(cellYen(input, c, 'x')).toBe(want); expect(c.issues).toEqual([]); });
  it.each(['1.5', '1億円', '12,34', '1,000.00', 'abc', 1.5, '99999999999999999999'])('金額 %s は読めず issue（黙って 0 にしない）', (input) => {
    const c = ctx(); const r = cellYen(input as never, c, 'p'); expect(r).toEqual({ $state: 'missing' }); expect(c.issues.length).toBe(1);
  });
  it.each([['', 'missing'], [undefined, 'missing'], [null, 'missing'], ['  ', 'missing'], ['調整中', 'pending'], ['未定', 'pending'], ['TBD', 'pending'], ['？', 'pending'], ['確認中', 'pending']])('空・未確定語 %j → %s', (input, state) => {
    const c = ctx(); expect(cellYen(input as never, c, 'x')).toMatchObject({ $state: state }); expect(cellDate(input as never, c, 'x')).toMatchObject({ $state: state }); expect(cellBool(input as never, c, 'x')).toMatchObject({ $state: state }); expect(c.issues).toEqual([]);
  });
  it('日付: 和暦・スラッシュ・全角。存在しない日付は issue', () => {
    const c = ctx();
    expect(cellDate('令和12年3月31日', c, 'a')).toBe('2030-03-31'); expect(cellDate('2030/3/31', c, 'a')).toBe('2030-03-31'); expect(cellDate('２０３０／３／３１', c, 'a')).toBe('2030-03-31');
    expect(c.issues).toEqual([]);
    expect(cellDate('2030/2/30', c, 'b')).toEqual({ $state: 'missing' }); expect(c.issues.length).toBe(1);
  });
  it.each([['はい', true], ['いいえ', false], ['○', true], ['×', false], ['Yes', true], ['無', false], [true, true]])('真偽 %s', (input, want) => { expect(cellBool(input as never, ctx(), 'x')).toBe(want); });
  it('真偽として読めない語は issue', () => { const c = ctx(); expect(cellBool('たぶん', c, 'x')).toEqual({ $state: 'missing' }); expect(c.issues.length).toBe(1); });
});

describe('名寄せ（FR-22）', () => {
  it.each([['(株)第一銀行', '株式会社第一銀行'], ['㈱第一銀行', '株式会社第一銀行'], ['株式会社 第一銀行', '第一銀行'], ['ＡＢＣ商事', 'abc商事'], ['ｱｲｳ', 'アイウ'], ['あいう', 'アイウ']])('%s と %s は同じ照合キー', (a, b) => { expect(lenderKey(a)).toBe(lenderKey(b)); });
  it('一意 → exact／該当なし → none／複数候補 → 未確定（候補を黙って選ばない）／空 → 未確定', () => {
    expect(matchLender('(株)第一銀行', MASTER)).toEqual({ state: 'exact', masterId: 'M-001', masterVersion: 'master-2030-03' });
    expect(matchLender('第三銀行', MASTER)).toEqual({ state: 'none', masterVersion: 'master-2030-03' });
    expect(matchLender('ABC商事', MASTER)).toMatchObject({ $state: 'pending', candidates: ['M-003', 'M-004'] });
    expect(matchLender('  ', MASTER)).toMatchObject({ $state: 'pending' });
  });
  it('マスタの同じ ID が複数の名称で当たっても 1 件として扱う', () => {
    const m = { version: 'v', entries: [{ masterId: 'M-1', names: ['第一銀行', '(株)第一銀行'] }] };
    expect(matchLender('第一銀行', m)).toMatchObject({ state: 'exact', masterId: 'M-1' });
  });
});

describe('取込データ → カーネル入力', () => {
  it('表記ゆれのある取込データが、評価用の標準データと同じ内容・同じハッシュになる', () => {
    const { input, issues } = normalizeCase(rawCase(), nc);
    expect(issues).toEqual([]);
    expect(validateCaseInput(input)).toEqual([]);
    const want = goodCase();
    expect(input.items.map((i) => [i.itemId, i.bookBalance, i.lenderMatch])).toEqual(want.items.map((i) => [i.itemId, i.bookBalance, i.lenderMatch]).map(([id, b, m]) => [id, b, { ...(m as object), masterVersion: 'master-2030-03' }]));
    expect(input.case).toMatchObject({ periodStart: '2029-04-01', periodEnd: '2030-03-31', glTotal: 150_000_000, asOf: '2030-04-10' });
  });
  it('取込の行の並びを変えても、整列後は同じハッシュ（同じ内容＝同じ入力）', () => {
    const a = normalizeCase(rawCase(), nc).input;
    const r = rawCase(); r.lenders!.reverse(); r.lenders!.forEach((l) => l.evidences!.reverse());
    expect(hashOf(normalizeCase(r, nc).input)).toBe(hashOf(a));
    expect(hashOf(canonicalOrder(a))).toBe(hashOf(a));
  });
  it('レビュータスクの期限超過は 基準日(asOf) との比較で確定する。承認済みは超過にならない。期限が未確定なら未確定のまま', () => {
    const r = rawCase();
    r.lenders![0]!.reviewTasks = [
      { taskId: 'T1', status: 'answered', qualified: 'はい', dueDate: '2030-04-09' }, // 超過
      { taskId: 'T2', status: 'answered', qualified: 'はい', dueDate: '2030-04-10' }, // 当日は超過ではない
      { taskId: 'T3', status: 'approved', qualified: 'はい', dueDate: '2020-01-01' }, // 承認済み
      { taskId: 'T4', status: 'answered', qualified: 'はい', dueDate: '未定' },
    ];
    const tasks = (normalizeCase(r, nc).input.items[0]!.review as { tasks: Array<{ taskId: string; overdue: unknown }> }).tasks;
    expect(Object.fromEntries(tasks.map((t) => [t.taskId, t.overdue]))).toEqual({ T1: true, T2: false, T3: false, T4: { $state: 'pending', reason: '未定' } });
  });
  it('誤りは行・項目のパスつきで全部返す。借入先ID重複・案件ID空・未知の種類', () => {
    const r = rawCase(); r.caseId = ' '; r.lenders![1]!.id = 'L1'; r.lenders![0]!.kind = '謎'; r.lenders![0]!.evidences![0]!.kind = '不明な書類'; r.glTotal = '1億';
    const { issues } = normalizeCase(r, nc);
    const paths = issues.map((i) => i.path);
    expect(paths).toEqual(expect.arrayContaining(['caseId', 'glTotal', 'lenders[0].kind', 'lenders[0].evidences[0].kind', 'lenders[1].id']));
  });
  it('借入先名が空 → 名寄せは未確定。ID が無ければ行番号', () => {
    const r = rawCase(); r.lenders![0]!.name = ''; delete r.lenders![0]!.id;
    const { input } = normalizeCase(r, nc);
    expect(input.items.map((i) => i.itemId).sort()).toEqual(['L2', 'row-1']);
    expect(input.items.find((i) => i.itemId === 'row-1')!.lenderMatch).toEqual({ $state: 'missing' });
  });
  it('対象外指定は ルールID（無ければ *）ごとの承認情報になる', () => {
    const r = rawCase(); r.lenders![0]!.exclusions = [{ ruleId: 'BL-005', status: 'approved', approvedBy: 'p1', approvalRef: 'A-1' }, { status: 'requested' }];
    const ex = normalizeCase(r, nc).input.items[0]!.exclusions as Record<string, { approval: Record<string, unknown> }>;
    expect(ex['BL-005']!.approval).toEqual({ status: 'approved', approvedBy: 'p1', approvalRef: 'A-1' });
    expect(ex['*']!.approval.status).toBe('requested');
  });
});

describe('対象外指定の重複', () => {
  it('同じ規則IDの対象外が複数あると issue になり、入力の並び順で結果が変わらない', () => {
    const a = { ruleId: 'BL-005', status: 'pending', approvedBy: '', approvalRef: '' };
    const b = { ruleId: 'BL-005', status: 'approved', approvedBy: '部長', approvalRef: 'REF-1' };
    const make = (xs: typeof a[]) => { const r = rawCase(); r.lenders![0]!.exclusions = xs; return normalizeCase(r, nc); };
    const x = make([a, b]), y = make([b, a]);
    expect(x.issues.some((i) => i.message.includes('重複'))).toBe(true);
    expect(hashOf(x.input)).toBe(hashOf(y.input));
  });
});
