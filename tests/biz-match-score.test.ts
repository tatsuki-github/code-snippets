import { describe, expect, it } from 'vitest';
import { activityFactor, mutualScore, rank, scoreOneWay, type Candidate, type Pref } from '../scripts/catalog/biz-library/matchScore';

const prefs: Pref[] = [
  { field: 'age', op: 'range', min: 27, max: 35, tolerance: 3, weight: 5 }, { field: 'area', op: 'in', value: ['東京', '神奈川'], weight: 3 },
  { field: 'interests', op: 'overlap', value: ['music', 'travel'], weight: 2 }, { field: 'smoker', op: 'eq', value: false, required: true },
];
describe('scoreOneWay', () => {
  it('重み付き平均(必須の条件は点数に入れない)。範囲外は tolerance まで直線で下がる', () => {
    expect(scoreOneWay(prefs, { age: 31, area: '東京', interests: ['music', 'travel', 'art'], smoker: false })).toEqual({ score: 1, hardFail: false, matched: ['age', 'area', 'interests', 'smoker'], missed: [] });
    expect(scoreOneWay(prefs, { age: 38, area: '神奈川', interests: ['music'], smoker: false }).score).toBe(0.4); // 年齢は範囲を 3 超えて 0、地域 1、趣味 0.5 → (0 + 3 + 1) / 10
    expect(scoreOneWay(prefs, { age: 29, area: '大阪', smoker: false }).score).toBe(0.5); // 趣味の属性なしは 0
    expect(scoreOneWay(prefs, { age: 36, area: '東京', interests: ['music'], smoker: false }).score).toBe(0.7333); // (5 × 0.6667 + 3 + 1) / 10
    expect(scoreOneWay(prefs, { age: 36, area: '東京', interests: ['music'], smoker: false }).missed).toEqual(['age', 'interests']);
  });
  it('必須の条件を満たさない(または属性がない)と hardFail', () => {
    expect(scoreOneWay(prefs, { age: 31, area: '東京', smoker: true })).toMatchObject({ hardFail: true, missed: expect.arrayContaining(['smoker']) });
    expect(scoreOneWay(prefs, { age: 31, area: '東京' }).hardFail).toBe(true);
  });
  it('各条件: eq(大文字小文字・全角を無視)・in・overlap(希望した項目のうち持っている割合)・range(片側だけ)・near', () => {
    const s = (p: Pref, v: unknown) => scoreOneWay([p], { x: v as never }).score;
    expect(s({ field: 'x', op: 'eq', value: 'Tokyo' }, ' ＴＯＫＹＯ ')).toBe(1); expect(s({ field: 'x', op: 'eq', value: 5 }, 5)).toBe(1); expect(s({ field: 'x', op: 'eq', value: 5 }, 6)).toBe(0);
    expect(s({ field: 'x', op: 'in', value: ['a', 'b'] }, 'B')).toBe(1); expect(s({ field: 'x', op: 'in', value: [1, 2] }, 3)).toBe(0);
    expect(s({ field: 'x', op: 'overlap', value: ['a', 'b', 'c', 'd'] }, ['a', 'c', 'z'])).toBe(0.5); expect(s({ field: 'x', op: 'overlap', value: [] }, [])).toBe(1); expect(s({ field: 'x', op: 'overlap', value: ['a'] }, 'A')).toBe(1);
    expect(s({ field: 'x', op: 'range', min: 30 }, 100)).toBe(1); expect(s({ field: 'x', op: 'range', max: 30 }, 31)).toBe(0); expect(s({ field: 'x', op: 'range', max: 30, tolerance: 4 }, 31)).toBe(0.75); expect(s({ field: 'x', op: 'range', min: 1 }, '5')).toBe(0);
    expect(s({ field: 'x', op: 'near', value: 30, tolerance: 10 }, 35)).toBe(0.5); expect(s({ field: 'x', op: 'near', value: 30, tolerance: 10 }, 45)).toBe(0);
  });
  it('条件がなければ 1。重み 0 だけでも 1。不正な条件は例外', () => {
    expect(scoreOneWay([], {}).score).toBe(1); expect(scoreOneWay([{ field: 'x', op: 'eq', value: 1, weight: 0 }], { x: 2 }).score).toBe(1);
    expect(() => scoreOneWay([{ field: 'x', op: 'near', value: 1, tolerance: 0 }], {})).toThrow(); expect(() => scoreOneWay([{ field: 'x', op: 'eq', value: 1, weight: -1 }], {})).toThrow();
    expect(() => scoreOneWay([{ field: 'x', op: 'range', min: 5, max: 1 }], {})).toThrow();
  });
});

describe('mutualScore / activityFactor', () => {
  const o = (score: number, hardFail = false) => ({ score, hardFail, matched: [], missed: [] });
  it('調和平均(片方が低いと全体が低い)。どちらかが hardFail なら 0', () => {
    expect(mutualScore(o(1), o(0.5))).toBe(0.6667); expect(mutualScore(o(0.8), o(0.8))).toBe(0.8); expect(mutualScore(o(0), o(0))).toBe(0); expect(mutualScore(o(1), o(1, true))).toBe(0);
  });
  it('最近活動している人を少し上げる: 今 1.0、半減期(14 日)で 0.85、遠い昔や不明は 0.7', () => {
    const now = Date.parse('2026-11-09T00:00:00Z'); const d = (n: number) => now - n * 86_400_000;
    expect([activityFactor(now, now), activityFactor(d(14), now), activityFactor(d(28), now), activityFactor(d(3650), now), activityFactor(undefined, now), activityFactor(now + 1000, now)]).toEqual([1, 0.85, 0.775, 0.7, 0.7, 1]);
    expect(() => activityFactor(now, now, 0)).toThrow();
  });
});

describe('rank', () => {
  const now = Date.parse('2026-11-09T00:00:00Z');
  const cands: Candidate[] = [
    { id: 'C2', attrs: { age: 31, area: '東京', interests: ['music', 'travel', 'art'], smoker: false }, lastActiveAt: now },
    { id: 'C3', attrs: { age: 38, area: '神奈川', interests: ['music'], smoker: false }, lastActiveAt: now },
    { id: 'C4', attrs: { age: 29, area: '大阪', smoker: false }, lastActiveAt: now },
    { id: 'C5', attrs: { age: 30, area: '東京', interests: ['music'], smoker: true }, lastActiveAt: now },
    { id: 'C6', attrs: { age: 36, area: '東京', interests: ['music'], smoker: false }, lastActiveAt: now },
  ];
  const me = { prefs, attrs: { age: 29, area: '東京', smoker: false } };
  it('相性の高い順(C2 1 > C6 0.8461 > C4 0.6667 > C3 0.5714)。必須を満たさない C5 は外れる', () => {
    const r = rank(me, cands, { now });
    expect(r.map((x) => [x.id, x.score])).toEqual([['C2', 1], ['C6', 0.8461], ['C4', 0.6667], ['C3', 0.5714]]);
    expect(r[1]!.mine.missed).toEqual(['age', 'interests']);
  });
  it('相手側の希望も効く: 相手が自分を希望外とするほど下がる。相手が必須条件で自分を外すと候補から消える', () => {
    const picky: Candidate = { id: 'P', attrs: { age: 31, area: '東京', interests: ['music', 'travel'], smoker: false }, prefs: [{ field: 'age', op: 'range', min: 40, max: 50, tolerance: 20, weight: 1 }], lastActiveAt: now };
    const strict: Candidate = { id: 'S', attrs: { age: 31, area: '東京', interests: ['music', 'travel'], smoker: false }, prefs: [{ field: 'area', op: 'eq', value: '大阪', required: true }], lastActiveAt: now };
    const r = rank(me, [picky, strict], { now });
    expect(r.map((x) => x.id)).toEqual(['P']); expect(r[0]!.theirs.score).toBe(0.45); expect(r[0]!.score).toBe(0.6207); // 自分→相手 1、相手→自分 0.45(29 歳は 40 から 11 下 → 1 − 11/20)の調和平均
  });
  it('除外する ID、活動の新しさ(同点なら最近のほうが上)、上位 N 件、ID の重複は例外', () => {
    const r = rank(me, cands, { now, exclude: new Set(['C2']), limit: 2 }); expect(r.map((x) => x.id)).toEqual(['C6', 'C4']);
    const same = rank({ prefs: [], attrs: {} }, [{ id: 'old', attrs: {}, lastActiveAt: now - 30 * 86_400_000 }, { id: 'new', attrs: {}, lastActiveAt: now }], { now }); expect(same.map((x) => x.id)).toEqual(['new', 'old']);
    expect(() => rank(me, [cands[0]!, cands[0]!], { now })).toThrow(/duplicate/);
  });
  it('多様性: 同じ値(地域)が上位に偏らないよう、2 件目以降は後ろへ回す(除外はしない)', () => {
    const r = rank(me, cands, { now, diversity: { field: 'area', maxPerValue: 1 } });
    expect(r.map((x) => [x.id, !!x.demoted])).toEqual([['C2', false], ['C4', false], ['C3', false], ['C6', true]]);
    expect(() => rank(me, cands, { now, diversity: { field: 'area', maxPerValue: 0 } })).toThrow();
  });
});
