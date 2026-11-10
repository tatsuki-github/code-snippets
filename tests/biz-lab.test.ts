import { describe, expect, it } from 'vitest';
import { downstream, initialRuns, markStarted, onFinished, readySteps, runStatus, topoOrder, validateDag, type Runs, type StepDef } from '../scripts/catalog/biz-library/workflowDag';
import { checkChar, hasValidCheckChar, parseSampleId, parseWell, plateCapacity, sampleId, wellAt, wellIndex, withCheckChar } from '../scripts/catalog/biz-library/labIds';

const P: StepDef[] = [{ id: 'qc', needs: [] }, { id: 'align', needs: ['qc'], retries: 2 }, { id: 'call', needs: ['align'] }, { id: 'annot', needs: ['call'] }, { id: 'stats', needs: ['qc'] }, { id: 'report', needs: ['annot', 'stats'] }];
const run = (runs: Runs, id: string, outcome: 'succeeded' | 'failed', now = 0) => onFinished(P, markStarted(P, runs, id, now), id, outcome, { nowMs: now });

describe('workflowDag: 定義の検証', () => {
  it('正しい定義は空。誤りは理由つき: 重複・未定義・自己依存・依存の重複・不正な ID・retries', () => {
    expect(validateDag(P)).toEqual([]);
    expect(validateDag([])).toEqual(['処理が 1 つもありません']);
    expect(validateDag([{ id: 'a', needs: [] }, { id: 'a', needs: [] }])[0]).toContain('重複');
    expect(validateDag([{ id: 'a', needs: ['x'] }])[0]).toContain('未定義');
    expect(validateDag([{ id: 'a', needs: ['a'] }])[0]).toContain('自分自身');
    expect(validateDag([{ id: 'a', needs: [] }, { id: 'b', needs: ['a', 'a'] }])[0]).toContain('重複');
    for (const id of ['', '1a', 'a b', 'a;b', 'x'.repeat(62)]) expect(validateDag([{ id, needs: [] }]), id).not.toEqual([]);
    for (const retries of [-1, 1.5, 11]) expect(validateDag([{ id: 'a', needs: [], retries }])[0]).toContain('retries');
    expect(validateDag(Array.from({ length: 501 }, (_, i) => ({ id: `s${i}`, needs: [] })))[0]).toContain('500');
  });
  it('循環を検出して経路を示す(直接・間接・離れた場所)', () => {
    expect(validateDag([{ id: 'a', needs: ['b'] }, { id: 'b', needs: ['a'] }])[0]).toMatch(/a → b → a|b → a → b/);
    const long = [{ id: 'a', needs: ['c'] }, { id: 'b', needs: ['a'] }, { id: 'c', needs: ['b'] }, { id: 'ok', needs: [] }];
    expect(validateDag(long)[0]).toContain('循環');
    expect(() => topoOrder(long)).toThrow(RangeError);
  });
  it('実行順と下流', () => {
    const order = topoOrder(P);
    for (const s of P) for (const n of s.needs) expect(order.indexOf(n)).toBeLessThan(order.indexOf(s.id));
    expect(order[0]).toBe('qc');
    expect(downstream(P, 'align').sort()).toEqual(['annot', 'call', 'report']);
    expect(downstream(P, 'report')).toEqual([]);
    expect(downstream(P, 'qc').sort()).toEqual(['align', 'annot', 'call', 'report', 'stats']);
  });
});

describe('workflowDag: 実行', () => {
  it('依存が成功するまで動かさず、成功したら次を動かせる(並列の枝は同時に)', () => {
    let runs = initialRuns(P);
    expect(readySteps(P, runs, 0)).toEqual(['qc']);
    expect(() => markStarted(P, runs, 'align', 0)).toThrow(); // まだ動かせない
    runs = run(runs, 'qc', 'succeeded').runs;
    expect(readySteps(P, runs, 0).sort()).toEqual(['align', 'stats']);
    runs = run(runs, 'stats', 'succeeded').runs;
    runs = run(runs, 'align', 'succeeded').runs;
    runs = run(runs, 'call', 'succeeded').runs;
    expect(readySteps(P, runs, 0)).toEqual(['annot']);
    expect(runStatus(P, runs)).toBe('running');
    runs = run(runs, 'annot', 'succeeded').runs;
    runs = run(runs, 'report', 'succeeded').runs;
    expect(runStatus(P, runs)).toBe('succeeded');
    expect(readySteps(P, runs, 0)).toEqual([]);
  });
  it('失敗したら待ち時間をおいて再試行(回数を使い切るまで)。待ち時間の間は動かさない', () => {
    let runs = run(initialRuns(P), 'qc', 'succeeded').runs;
    const r1 = run(runs, 'align', 'failed', 1000);
    expect(r1.retried).toBe(true);
    expect(r1.runs.align).toEqual({ state: 'pending', attempts: 1, notBefore: 1000 + 60_000 });
    expect(readySteps(P, r1.runs, 1000)).toEqual(['stats']);        // align は待ち
    expect(readySteps(P, r1.runs, 61_000).sort()).toEqual(['align', 'stats']);
    const r2 = onFinished(P, markStarted(P, r1.runs, 'align', 61_000), 'align', 'failed', { nowMs: 61_000 });
    expect(r2.runs.align!.notBefore).toBe(61_000 + 120_000); // 待ち時間は倍々(上限 1 時間)
    const r3 = onFinished(P, markStarted(P, r2.runs, 'align', 200_000), 'align', 'failed', { nowMs: 200_000 });
    expect(r3.retried).toBe(false);
    expect(r3.runs.align!.state).toBe('failed');
    expect(r3.runs.align!.attempts).toBe(3); // 初回 + 再試行 2 回
  });
  it('再試行を使い切った失敗は下流を見送る(動かさない)。独立した枝は続け、全体は failed', () => {
    let runs = run(initialRuns(P), 'qc', 'succeeded').runs;
    runs = onFinished(P, markStarted(P, runs, 'align', 0), 'align', 'failed', { nowMs: 0, backoffMs: () => 0 }).runs;
    runs = onFinished(P, markStarted(P, runs, 'align', 0), 'align', 'failed', { nowMs: 0, backoffMs: () => 0 }).runs;
    runs = onFinished(P, markStarted(P, runs, 'align', 0), 'align', 'failed', { nowMs: 0, backoffMs: () => 0 }).runs;
    expect(Object.fromEntries(Object.entries(runs).map(([k, v]) => [k, v.state]))).toEqual({ qc: 'succeeded', align: 'failed', call: 'skipped', annot: 'skipped', stats: 'pending', report: 'skipped' });
    expect(runStatus(P, runs)).toBe('running'); // 独立した stats がまだ動かせる
    runs = run(runs, 'stats', 'succeeded').runs;
    expect(runStatus(P, runs)).toBe('failed');
    expect(readySteps(P, runs, 0)).toEqual([]);
  });
  it('retryable: false の失敗(品質検査の不合格など)は、再試行が残っていても確定の失敗にして下流を見送る', () => {
    const runs = run(initialRuns(P), 'qc', 'succeeded').runs;
    const r = onFinished(P, markStarted(P, runs, 'align', 0), 'align', 'failed', { nowMs: 0, retryable: false });
    expect(r.retried).toBe(false);
    expect(r.runs.align).toEqual({ state: 'failed', attempts: 1 });
    expect(r.runs.call!.state).toBe('skipped');
  });
  it('running でない処理の完了通知は例外(二重の通知・存在しない処理)。状態は変更されない', () => {
    const runs = initialRuns(P);
    expect(() => onFinished(P, runs, 'qc', 'succeeded', { nowMs: 0 })).toThrow(/not running/);
    const done = run(runs, 'qc', 'succeeded').runs;
    expect(() => onFinished(P, done, 'qc', 'failed', { nowMs: 0 })).toThrow(/not running/);
    expect(() => onFinished(P, runs, 'nope', 'succeeded', { nowMs: 0 })).toThrow();
    expect(runs.qc!.state).toBe('pending');
    expect(runStatus(P, runs)).toBe('pending');
  });
  it('入力の状態を書き換えない(純粋)', () => {
    const runs = initialRuns(P);
    const snapshot = JSON.stringify(runs);
    markStarted(P, runs, 'qc', 0);
    run(runs, 'qc', 'failed');
    expect(JSON.stringify(runs)).toBe(snapshot);
  });
  it('再試行中に届いた以前の試行の完了通知を拒否する', () => {
    const afterQc = run(initialRuns(P), 'qc', 'succeeded').runs;
    const first = markStarted(P, afterQc, 'align', 0);
    const retry = onFinished(P, first, 'align', 'failed', { nowMs: 0, backoffMs: () => 0, expectedAttempt: 1 });
    const second = markStarted(P, retry.runs, 'align', 0);
    expect(() => onFinished(P, second, 'align', 'succeeded', { nowMs: 0, expectedAttempt: 1 })).toThrow(/stale attempt/);
    expect(onFinished(P, second, 'align', 'succeeded', { nowMs: 0, expectedAttempt: 2 }).runs.align)
      .toEqual({ state: 'succeeded', attempts: 2 });
  });
  it('不正な待ち時間で処理を再試行に戻さない', () => {
    const afterQc = run(initialRuns(P), 'qc', 'succeeded').runs;
    const active = markStarted(P, afterQc, 'align', 0);
    for (const wait of [-1, NaN, Infinity]) {
      expect(() => onFinished(P, active, 'align', 'failed', { nowMs: 0, backoffMs: () => wait }))
        .toThrow(/invalid workflow retry delay/);
    }
    expect(active.align).toEqual({ state: 'running', attempts: 1 });
  });
});

describe('labIds: ウェル位置', () => {
  it('解釈: 大文字小文字・0 埋め・全角・空白を吸収。範囲外は null', () => {
    for (const s of ['A1', 'a1', 'A01', 'Ａ１', ' a 01 ']) expect(parseWell(s), s).toEqual({ row: 0, col: 1, label: 'A01' });
    expect(parseWell('H12')).toEqual({ row: 7, col: 12, label: 'H12' });
    for (const bad of ['I1', 'A0', 'A13', 'A', '1A', '', 'AA1', 'A1B', 'A-1', 'A100']) expect(parseWell(bad), bad).toBeNull();
    expect(parseWell('P24', 384)).toMatchObject({ row: 15, col: 24 });
    expect(parseWell('P24', 96)).toBeNull();
    expect(parseWell('Q1', 384)).toBeNull();
  });
  it('通し番号との相互変換(列順・行順)、全ウェルが重複なく並ぶ', () => {
    expect([wellAt(0).label, wellAt(1).label, wellAt(8).label, wellAt(95).label]).toEqual(['A01', 'B01', 'A02', 'H12']);
    expect([wellAt(0, 96, 'row').label, wellAt(1, 96, 'row').label, wellAt(12, 96, 'row').label, wellAt(95, 96, 'row').label]).toEqual(['A01', 'A02', 'B01', 'H12']);
    for (const [plate, order] of [[96, 'column'], [96, 'row'], [384, 'column'], [384, 'row']] as const) {
      const labels = Array.from({ length: plateCapacity(plate) }, (_, i) => wellAt(i, plate, order));
      expect(new Set(labels.map((w) => w.label)).size).toBe(plateCapacity(plate));
      labels.forEach((w, i) => expect(wellIndex(w, plate, order)).toBe(i));
    }
    for (const bad of [-1, 96, 1.5, NaN]) expect(() => wellAt(bad)).toThrow(RangeError);
  });
});

describe('labIds: 検体 ID の検査文字', () => {
  it('付与と検証。小文字・ハイフン・空白を許容。連番の取り出し', () => {
    const id = sampleId(123);
    expect(id).toMatch(/^S00000123[0-9A-Z]$/);
    expect(parseSampleId(id)).toEqual({ id, seq: 123 });
    expect(parseSampleId(` ${id.slice(0, 5)}-${id.slice(5).toLowerCase()} `)).toEqual({ id, seq: 123 });
    expect(parseSampleId('Ｓ０００００１２３' + id.slice(-1))).toEqual({ id, seq: 123 });
    for (const bad of ['', 'S123', 'X00000123' + id.slice(-1), 'S0000012', id + '0', 'S0000012!' + id.slice(-1)]) expect(parseSampleId(bad), bad).toBeNull();
    for (const bad of [0, -1, 1.5, 100_000_000]) expect(() => sampleId(bad)).toThrow(RangeError);
    expect(() => checkChar('ab!')).toThrow(RangeError);
  });
  it('1 文字の読み間違いは必ず検出される(全位置 × 全文字)', () => {
    const ids = [1, 42, 123456, 99_999_999].map(sampleId);
    let tried = 0;
    for (const id of ids) for (let i = 1; i < id.length; i++) for (const ch of '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      if (ch === id[i]) continue;
      tried++;
      expect(hasValidCheckChar(id.slice(0, i) + ch + id.slice(i + 1)), `${id} ${i} ${ch}`).toBe(false);
    }
    expect(tried).toBeGreaterThan(500);
  });
  it('隣り合う文字の入れ替えはほとんど検出される(98% 以上)', () => {
    let swapped = 0, caught = 0;
    for (let seq = 1; seq <= 2000; seq++) {
      const id = sampleId(seq);
      for (let i = 1; i < id.length - 1; i++) {
        if (id[i] === id[i + 1]) continue;
        swapped++;
        if (!hasValidCheckChar(id.slice(0, i) + id[i + 1] + id[i] + id.slice(i + 2))) caught++;
      }
    }
    expect(caught / swapped).toBeGreaterThan(0.98);
  });
  it('既知の値: 検査文字は決定的で、すべての連番で自己検証が通る', () => {
    expect(withCheckChar('S00000001')).toBe(sampleId(1));
    for (let seq = 1; seq <= 5000; seq++) expect(parseSampleId(sampleId(seq))?.seq).toBe(seq);
  });
});
