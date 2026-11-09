import { describe, expect, it } from 'vitest';
import { bpmShiftPct, camelotStr, keyRelation, keyScore, mixScore, orderSet, shiftedKey, toCamelot } from '../scripts/catalog/biz-library/harmonicMix';

const c = (s: string) => camelotStr(toCamelot(s)!);
describe('toCamelot', () => {
  it('全 24 キーが Camelot の標準の対応と一致する(C=8B, G=9B, …, Am=8A, Em=9A, …)', () => {
    const major: Record<string, string> = { C: '8B', G: '9B', D: '10B', A: '11B', E: '12B', B: '1B', 'F#': '2B', Db: '3B', Ab: '4B', Eb: '5B', Bb: '6B', F: '7B' };
    const minor: Record<string, string> = { Am: '8A', Em: '9A', Bm: '10A', 'F#m': '11A', 'C#m': '12A', 'G#m': '1A', 'D#m': '2A', Bbm: '3A', Fm: '4A', Cm: '5A', Gm: '6A', Dm: '7A' };
    for (const [k, v] of [...Object.entries(major), ...Object.entries(minor)]) expect(c(k), k).toBe(v);
  });
  it('異名同音(♯/♭)・長短の書き方・Camelot 表記(0 埋め・小文字)・全角', () => {
    expect([c('C#m'), c('Dbm'), c('A minor'), c('a'.toUpperCase() + ' major'), c('F♯m'), c('B♭'), c('08b'), c('8a'), c('Ｅｍ'), c('Gb'), c('F# major'), c('Cmin'), c('Cmaj')]).toEqual(['12A', '12A', '8A', '11B', '11A', '6B', '8B', '8A', '9A', '2B', '2B', '5A', '8B']);
  });
  it('解釈できない値は null', () => { for (const bad of ['', 'H', 'X#', '13A', '0A', 'Am7', 'hello', 'E#x']) expect(toCamelot(bad), bad).toBeNull(); });
});

describe('keyRelation / keyScore', () => {
  it('同じ・隣(±1、12 と 1 もつながる)・平行調・+2・斜め・+7・無関係', () => {
    const r = (a: string, b: string) => keyScore(a, b)!.relation;
    expect([r('Am', 'Am'), r('Am', 'Em'), r('Am', 'Dm'), r('Am', 'C'), r('Am', 'Bm'), r('Am', 'G'), r('Am', 'Dm'), r('Am', 'Bbm'), r('G#m', 'C#m'), r('C#m', 'G#m')]).toEqual(['same', 'adjacent', 'adjacent', 'relative', 'energy_boost', 'diagonal', 'adjacent', 'plus7', 'adjacent', 'adjacent']); // Am(8A)→Bbm(3A) は 7 つ先
    expect(keyRelation({ n: 8, mode: 'A' }, { n: 3, mode: 'A' })).toBe('plus7'); // 8A → 3A は 7 つ先
    expect(keyRelation({ n: 12, mode: 'A' }, { n: 1, mode: 'B' })).toBe('diagonal');
    expect(keyScore('Am', 'Bm')!.score).toBe(0.6); expect(keyScore('Am', 'xx')).toBeNull();
  });
});

describe('bpmShiftPct / shiftedKey', () => {
  it('必要なピッチ変更(%)。倍テンポ・半テンポが近ければそちらで合わせる', () => {
    expect(bpmShiftPct(128, 124)).toEqual({ pct: 3.23, ratio: 1 }); expect(bpmShiftPct(124, 128).pct).toBeCloseTo(-3.125, 1);
    expect(bpmShiftPct(128, 64)).toEqual({ pct: 0, ratio: 2 }); expect(bpmShiftPct(70, 140)).toEqual({ pct: 0, ratio: 0.5 });
    expect(bpmShiftPct(128, 128)).toEqual({ pct: 0, ratio: 1 });
    expect(() => bpmShiftPct(0, 120)).toThrow(); expect(() => bpmShiftPct(120, NaN)).toThrow();
  });
  it('ピッチ +6% は約 1 半音上(Am → A#m = 3A)。±3% 未満では動かない。範囲外は例外', () => {
    expect(camelotStr(shiftedKey('Am', 6)!)).toBe('3A'); expect(camelotStr(shiftedKey('Am', 2)!)).toBe('8A'); expect(camelotStr(shiftedKey('Am', -6)!)).toBe('1A');
    expect(camelotStr(shiftedKey('C', 12.25)!)).toBe('10B'); // 約 2 半音上: C が D(10B)になる
    expect(shiftedKey('xx', 0)).toBeNull(); expect(() => shiftedKey('Am', 200)).toThrow();
  });
});

describe('mixScore / orderSet', () => {
  const A = { id: 'a', bpm: 128, key: 'Am', energy: 6 };
  it('キー 0.6 + テンポ 0.4。同じキー・同じテンポは満点。テンポのずれが大きいほど下がる。範囲外は 0', () => {
    expect(mixScore(A, { id: 'x', bpm: 128, key: 'Am', energy: 6 }).score).toBe(1);
    const b = mixScore(A, { id: 'b', bpm: 126, key: 'Em', energy: 7 });
    expect(b).toMatchObject({ key: 'adjacent', bpmRatio: 1 }); expect(b.score).toBeCloseTo(0.54 + 0.4 * (1 - 1.587 / 6), 3);
    expect(mixScore(A, { id: 'x', bpm: 140, key: 'Am' })).toMatchObject({ score: 0, reason: 'bpm_out_of_range' });
    expect(mixScore(A, { id: 'x', bpm: 128, key: 'zz' })).toMatchObject({ score: 0, reason: 'unknown_key' });
    expect(mixScore(A, { id: 'x', bpm: 135, key: 'Am' }, { maxPitchPct: 10 }).score).toBeGreaterThan(0.6);
  });
  it('エナジーの差が上限(既定 3)を超えると 1 つ超えるごとに 15% 減点', () => {
    const s = (e: number) => mixScore({ ...A, energy: 2 }, { id: 'x', bpm: 128, key: 'Am', energy: e }).score;
    expect([s(2), s(5), s(6), s(7)]).toEqual([1, 1, 0.85, 0.7]);
  });
  it('並べ替え: 最初の曲から相性の良い曲を順に。開始の指定・同点は入力順・重複 id と未知の開始曲は例外・空は空', () => {
    const t = [{ id: 'a', bpm: 128, key: 'Am' }, { id: 'c', bpm: 130, key: 'F#m' }, { id: 'b', bpm: 126, key: 'Em' }];
    const r = orderSet(t); expect(r.order).toEqual(['a', 'b', 'c']); expect(r.transitions.map((x) => [x.from, x.to])).toEqual([['a', 'b'], ['b', 'c']]);
    expect(orderSet(t, 'c').order[0]).toBe('c');
    expect(orderSet([{ id: 'x', bpm: 128, key: 'Am' }, { id: 'y', bpm: 128, key: 'Am' }]).order).toEqual(['x', 'y']);
    expect(() => orderSet([...t, t[0]!])).toThrow(/duplicate/); expect(() => orderSet(t, 'zz')).toThrow(/unknown/); expect(orderSet([])).toEqual({ order: [], transitions: [] });
  });
});
