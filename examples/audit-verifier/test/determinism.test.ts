import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runKernel, type CaseInput } from '../src/kernel/kernel';
import { canonicalOrder } from '../src/normalize';
import { canonicalize, diffJson, hashOf, CanonicalJsonError } from '../src/lib/canonicalJson';
import { assertCaseInput, validateCaseInput } from '../src/schema';
import { loanExistence } from '../src/rules/loanExistence';
import { goodCase } from './fixtures';

// ---- 決定論（FR-05 / AC-03）: カーネルは時刻・乱数・外部通信・環境に触れない ----
describe('カーネルの純粋性（静的検査）', () => {
  // 判定カーネルと、それが使う式評価器（lib/ruleExpr.ts）。どちらも純粋であること
  const targets = [...readdirSync(join(__dirname, '../src/kernel')).filter((f) => f.endsWith('.ts')).map((f) => `kernel/${f}`), 'lib/ruleExpr.ts'];
  const dir = join(__dirname, '../src');
  const files = targets;
  const FORBIDDEN = [/\bDate\b/, /\bMath\.random\b/, /\bperformance\b/, /\bfetch\b/, /\bprocess\b/, /\brequire\(/, /from 'node:/, /\bcrypto\b/, /\bsetTimeout\b/, /\bsetInterval\b/, /\bglobalThis\b/, /\bconsole\b/, /Intl\./, /localeCompare/, /toLocale/];
  it.each(files)('%s に禁止 API がない', (f) => {
    const src = readFileSync(join(dir, f), 'utf8').split('\n').filter((l) => !l.trim().startsWith('*') && !l.trim().startsWith('//') && !l.trim().startsWith('/*')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const re of FORBIDDEN) {
      // コメント行内の文言は除外済み。文字列リテラル中の語（エラーメッセージ等）は許容しないよう、ここでは素直に全体を見る
      expect(src.match(re), `${f} が ${re} を含む`).toBeNull();
    }
  });
  it('カーネルが import してよいのは同じ階層と lib/ruleExpr だけ（依存が増えると決定論の境界が崩れる）', () => {
    for (const f of files) {
      const imports = [...readFileSync(join(dir, f), 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1] as string);
      for (const i of imports) expect(i === '../lib/ruleExpr' || (f.startsWith('lib/') ? false : i.startsWith('./')), `${f} imports ${i}`).toBe(true);
    }
  });
});

// ---- 乱数入力で性質を確認する（固定シードの自前 PRNG。テスト自身も決定論にする） ----
function prng(seed: number) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; }; }
const pick = <T>(r: () => number, xs: T[]): T => xs[Math.floor(r() * xs.length)] as T;

function randomCase(r: () => number): CaseInput {
  const c = goodCase();
  if (r() < 0.3) return c; // 3 割は無傷のケース（合格側の検査が空振りしないように）
  const tags = (): Json2 => (r() < 0.5 ? { $state: 'pending', reason: 'x' } : { $state: 'missing' });
  const maybe = <T>(v: T, p: number): T | Json2 => (r() < p ? tags() : v);
  c.case.glTotal = maybe(pick(r, [150_000_000, 149_999_999]), 0.1) as never;
  c.case.materialityClass = maybe(pick(r, ['A', 'B', 'Z']), 0.1) as never;
  for (const it of c.items) {
    it.bookBalance = maybe(pick(r, [100_000_000, 50_000_000, 0, 300_000_000]), 0.1) as never;
    it.repaidInPeriod = maybe(pick(r, [true, false]), 0.1) as never;
    it.relatedParty = maybe(pick(r, [true, false]), 0.1) as never;
    it.lenderMatch = pick(r, [{ state: 'exact', masterId: 'M' }, { state: 'none' }, tags()]) as never;
    const evs = it.evidences as Array<Record<string, unknown>>;
    for (const e of evs) {
      if (e.kind === 'bank_confirmation') {
        e.balanceDate = maybe(pick(r, ['2030-03-31', '2030-03-30']), 0.15);
        e.statedBalance = maybe(pick(r, [100_000_000, 50_000_000, 1]), 0.15);
      }
      if (r() < 0.1) e.kind = maybe('contract', 0.5);
    }
    if (r() < 0.2) evs.pop();
    it.review = { tasks: r() < 0.5 ? [] : [{ taskId: 'T', status: pick(r, ['approved', 'answered']), qualified: maybe(pick(r, [true, false]), 0.2), overdue: maybe(pick(r, [true, false]), 0.2) }] } as never;
    it.contract = { validFrom: maybe('2025-01-01', 0.15), validTo: maybe(pick(r, ['2035-01-01', '2029-01-01']), 0.15) } as never;
    if (r() < 0.2) it.reconciliations = [{ amount: maybe(pick(r, [-1, 1, 0]), 0.2) }] as never;
  }
  return c;
}
type Json2 = { $state: 'pending' | 'missing'; reason?: string };

describe('性質テスト（乱数 500 ケース）', () => {
  const N = 500;
  const cases = Array.from({ length: N }, (_, i) => randomCase(prng(i + 1)));

  it('スキーマ検証済みの入力ではカーネルは例外を投げない', () => {
    for (const c of cases) { expect(validateCaseInput(c)).toEqual([]); expect(() => runKernel(c, loanExistence)).not.toThrow(); }
  });
  it('同じ入力は何度実行しても完全一致する（AC-03）', () => {
    for (const c of cases) expect(canonicalize(runKernel(c, loanExistence))).toBe(canonicalize(runKernel(structuredClone(c), loanExistence)));
  });
  it('配列の並びが違っても、整列後は完全一致する（同じ内容＝同じハッシュ＝同じ結果）', () => {
    const r = prng(99);
    for (const c of cases) {
      const shuffled = structuredClone(c);
      shuffled.items.sort(() => r() - 0.5);
      for (const it of shuffled.items) (it.evidences as unknown[]).sort(() => r() - 0.5);
      expect(hashOf(canonicalOrder(shuffled))).toBe(hashOf(canonicalOrder(c)));
      expect(canonicalize(runKernel(canonicalOrder(shuffled), loanExistence))).toBe(canonicalize(runKernel(canonicalOrder(c), loanExistence)));
    }
  });
  it('整列しなくても、個別結果（outcome）は並びに依存しない（根拠の記録だけが変わりうる）', () => {
    const r = prng(7);
    const outcomes = (x: CaseInput) => runKernel(x, loanExistence).findings.map((f) => `${f.ruleId}@${f.scopeId}=${f.outcome}`);
    for (const c of cases) {
      const s = structuredClone(c);
      s.items.sort(() => r() - 0.5);
      for (const it of s.items) (it.evidences as unknown[]).sort(() => r() - 0.5);
      expect(outcomes(s)).toEqual(outcomes(c));
    }
  });
  it('必須入力が未確定／欠損のルールは Pass にならない（AC-04）。読んだ入力に未確定があれば Pass/Fail 以外か、他の条件で確定している', () => {
    for (const c of cases) {
      for (const f of runKernel(c, loanExistence).findings) {
        if (f.outcome === 'InputPending') expect(f.pending.length).toBeGreaterThan(0);
        if (f.outcome === 'Pass') expect(f.pending).toEqual([]);
      }
    }
  });
  it('全体結果が合格のとき、必須ルールに InputPending / NeedsHuman / Fail は 1 件もない', () => {
    for (const c of cases) {
      const r = runKernel(c, loanExistence);
      if (r.overall === 'Passed') expect(r.findings.filter((f) => f.severity === 'required' && ['Fail', 'NeedsHuman', 'InputPending'].includes(f.outcome))).toEqual([]);
    }
    expect(cases.some((c) => runKernel(c, loanExistence).overall === 'Passed')).toBe(true); // 合格ケースも含まれている（検査が空振りしていない）
    expect(cases.some((c) => runKernel(c, loanExistence).overall === 'Hold')).toBe(true);
    expect(cases.some((c) => runKernel(c, loanExistence).overall === 'Failed')).toBe(true);
  });
  it('単調性: 入力の確定値を未確定にしても、合格が増えることはない', () => {
    const r = prng(1234);
    const rank = { Passed: 0, Hold: 1, Failed: 2 } as const;
    for (const c of cases.slice(0, 200)) {
      const base = runKernel(c, loanExistence).overall;
      const m = structuredClone(c);
      const it = pick(r, m.items);
      it.bookBalance = { $state: 'pending' } as never;
      const after = runKernel(m, loanExistence).overall;
      if (base !== 'Passed') expect(after).not.toBe('Passed');
      expect(rank[after]).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('スキーマ検証・往復変換（AC-09）', () => {
  it('goodCase は有効。JSON の往復で欠落・型ずれがない', () => {
    const c = goodCase();
    expect(validateCaseInput(c)).toEqual([]);
    expect(canonicalize(JSON.parse(JSON.stringify(c)))).toBe(canonicalize(c));
    expect(diffJson(c, JSON.parse(canonicalize(c)))).toEqual([]);
  });
  it.each([
    ['小数の金額', (c: CaseInput) => { c.items[0]!.bookBalance = 1.5; }, 'bookBalance'],
    ['存在しない日付', (c: CaseInput) => { c.case.periodEnd = '2030-02-30'; }, 'periodEnd'],
    ['安全でない整数', (c: CaseInput) => { c.case.glTotal = 2 ** 60; }, 'glTotal'],
    ['不正な $state', (c: CaseInput) => { c.items[0]!.bookBalance = { $state: 'unknown' } as never; }, 'bookBalance'],
    ['itemId 重複', (c: CaseInput) => { c.items[1]!.itemId = 'L1'; }, 'itemId'],
    ['schemaVersion 違い', (c: CaseInput) => { (c as { schemaVersion: number }).schemaVersion = 1; }, 'schemaVersion'],
  ])('%s を拒否する', (_n, mutate, where) => {
    const c = goodCase(); mutate(c);
    const issues = validateCaseInput(c);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.map((i) => i.path).join()).toContain(where);
    expect(() => assertCaseInput(c)).toThrow(/invalid case input/);
  });
});

describe('正規化 JSON（canonicalize / hashOf）', () => {
  it('キー順・空白に依存せず、配列の順序は保持する', () => {
    expect(canonicalize({ b: 1, a: [2, 1], c: { z: null, y: 'é' } })).toBe('{"a":[2,1],"b":1,"c":{"y":"é","z":null}}');
    expect(hashOf({ a: 1, b: 2 })).toBe(hashOf({ b: 2, a: 1 }));
    expect(hashOf([1, 2])).not.toBe(hashOf([2, 1]));
  });
  it('-0 は 0。キーは UTF-16 コード単位順（サロゲートペアと BMP の境界）', () => {
    expect(canonicalize({ n: -0 })).toBe('{"n":0}');
    // U+FF5E(FF5E) と U+1F600(D83D DE00): UTF-16 では D83D < FF5E なので絵文字が先
    expect(canonicalize({ '～': 1, '😀': 2 })).toBe('{"😀":2,"～":1}');
  });
  it.each([
    [undefined, 'undefined'], [Number.NaN, 'non-finite'], [Number.POSITIVE_INFINITY, 'non-finite'], [10n, 'bigint'], [new Date(0), 'unsupported object'], [new Map(), 'unsupported object'], ['\ud800', 'lone surrogate'], [() => 1, 'function'],
  ])('%s を拒否する（黙って落とすとハッシュが環境で変わる）', (v, msg) => { expect(() => canonicalize({ v })).toThrow(CanonicalJsonError); expect(() => canonicalize({ v })).toThrow(new RegExp(String(msg))); });
  it('循環参照を拒否。同じ参照を 2 回使うのは循環ではない', () => {
    const a: Record<string, unknown> = {}; a.self = a;
    expect(() => canonicalize(a)).toThrow(/circular/);
    const shared = { x: 1 };
    expect(canonicalize({ p: shared, q: shared })).toBe('{"p":{"x":1},"q":{"x":1}}');
  });
  it('diffJson は差分を JSON Pointer で返す', () => {
    expect(diffJson({ a: [1, 2], b: 'x' }, { a: [1, 3, 4], c: true })).toEqual([
      { path: '/a/1', op: 'replace', before: 2, after: 3 }, { path: '/a/2', op: 'add', after: 4 }, { path: '/b', op: 'remove', before: 'x' }, { path: '/c', op: 'add', after: true },
    ]);
  });
});
