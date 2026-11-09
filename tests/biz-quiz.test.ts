import { describe, expect, it } from 'vitest';
import { buildAttempt, canAttempt, grade, normalizeText, seededShuffle, validateQuestions, type Question } from '../scripts/catalog/biz-library/quizGrading';

const qs: Question[] = [
  { id: 'q1', kind: 'single', choices: ['a', 'b', 'c'], answer: 'b' },
  { id: 'q2', kind: 'multiple', points: 3, choices: ['w', 'x', 'y', 'z'], answer: ['w', 'x', 'y'] },
  { id: 'q3', kind: 'multiple', points: 3, choices: ['w', 'x', 'y', 'z'], answer: ['w', 'x', 'y'], partial: true },
  { id: 'q4', kind: 'text', points: 2, answer: ['危険予知', 'KY'] },
];
const t = (s: string) => new Date(`2026-11-09T${s}:00Z`);

describe('quizGrading', () => {
  it('同じ種なら同じ並び、種が違えば並びが変わる。元の配列は変更しない', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    expect(seededShuffle(items, 's1')).toEqual(seededShuffle(items, 's1'));
    expect(seededShuffle(items, 's1')).not.toEqual(seededShuffle(items, 's2'));
    expect([...seededShuffle(items, 's1')].sort((a, b) => a - b)).toEqual(items);
    expect(items[0]).toBe(0);
  });
  it('buildAttempt は正解を含めず、pick で抽選する', () => {
    const p = buildAttempt(qs, { seed: 'x', pick: 2 });
    expect(p).toHaveLength(2);
    expect(JSON.stringify(p)).not.toContain('answer');
    expect(buildAttempt(qs, { seed: 'x', shuffleChoices: false }).find((q) => q.id === 'q1')!.choices).toEqual(['a', 'b', 'c']);
  });
  it('単一・複数(全問正解のみ)・部分点・記述(全角/大文字/空白の違いを無視)', () => {
    const r = grade(qs, { q1: 'b', q2: ['w', 'x'], q3: ['w', 'x', 'z'], q4: ' ｋｙ ' }, { passPercent: 60 });
    expect(r.results.map((x) => x.earned)).toEqual([1, 0, 1, 2]); // q3: (2-1)/3*3 = 1
    expect(r).toMatchObject({ earned: 4, total: 9, percent: 44, passed: false });
  });
  it('部分点は 0 未満にならない。全部選ぶと誤答分が引かれる', () => {
    expect(grade(qs, { q3: ['z'] }, { passPercent: 0, questionIds: ['q3'] }).earned).toBe(0);
    expect(grade(qs, { q3: ['w', 'x', 'y', 'z'] }, { passPercent: 0, questionIds: ['q3'] }).earned).toBe(2);
    expect(grade(qs, { q2: ['w', 'x', 'y', 'z'] }, { passPercent: 0, questionIds: ['q2'] }).earned).toBe(0);
  });
  it('合格判定は整数で行う(2/3 は 66% だが 67% 以上の基準では不合格、66% なら合格)', () => {
    const three: Question[] = ['a', 'b', 'c'].map((id) => ({ id, kind: 'single', choices: ['o', 'x'], answer: 'o' }));
    const ans = { a: 'o', b: 'o', c: 'x' };
    expect(grade(three, ans, { passPercent: 67 }).passed).toBe(false);
    expect(grade(three, ans, { passPercent: 66 }).passed).toBe(true);
    expect(grade(three, {}, { passPercent: 0 }).passed).toBe(true);
    expect(grade(three, {}, { passPercent: 0 }).results.every((r) => !r.answered)).toBe(true);
  });
  it('出題外の回答は数えず、未知の設問 ID は例外。選択肢に無い値は無視', () => {
    expect(grade(qs, { q1: 'b', q4: 'KY' }, { passPercent: 100, questionIds: ['q1'] })).toMatchObject({ earned: 1, total: 1, passed: true });
    expect(() => grade(qs, {}, { passPercent: 50, questionIds: ['nope'] })).toThrow(RangeError);
    expect(grade(qs, { q2: ['w', 'x', 'y', '__proto__'] }, { passPercent: 0, questionIds: ['q2'] }).earned).toBe(3);
    expect(() => grade(qs, {}, { passPercent: 101 })).toThrow(RangeError);
  });
  it('validateQuestions は重複・正解が選択肢に無い・配点不正を指摘', () => {
    expect(validateQuestions(qs)).toEqual([]);
    expect(validateQuestions([{ id: 'a', kind: 'single', choices: ['x', 'x'], answer: 'y' }, { id: 'a', kind: 'text', points: 0, answer: [' '] }]).length).toBe(5);
  });
  it('canAttempt: 合格済み・受験中・回数上限・間隔', () => {
    const done = { startedAt: t('01:00'), submittedAt: t('01:10'), passed: false };
    expect(canAttempt([], { now: t('02:00') })).toEqual({ ok: true });
    expect(canAttempt([{ ...done, passed: true }], { now: t('02:00') })).toMatchObject({ reason: 'passed' });
    expect(canAttempt([{ ...done, passed: true }], { now: t('02:00'), allowAfterPass: true })).toEqual({ ok: true });
    expect(canAttempt([{ startedAt: t('01:00') }], { now: t('02:00') })).toMatchObject({ reason: 'in_progress' });
    expect(canAttempt([done, done], { now: t('09:00'), maxAttempts: 2 })).toMatchObject({ reason: 'max_attempts' });
    expect(canAttempt([done], { now: t('01:30'), cooldownMin: 60 })).toEqual({ ok: false, reason: 'cooldown', nextAt: t('02:10') });
    expect(canAttempt([done], { now: t('02:10'), cooldownMin: 60 })).toEqual({ ok: true });
  });
  it('normalizeText', () => expect(normalizeText('  Ａｂ　 c ')).toBe('ab c'));
});
