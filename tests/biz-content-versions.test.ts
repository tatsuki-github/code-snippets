import { describe, expect, it } from 'vitest';
import { completeness, diffFields, liveVersion, timeline, validateSchedule, type Version } from '../scripts/catalog/biz-library/contentVersions';

const J = (s: string) => `2026-${s}+09:00`;
const V = (n: number, publishAt: string | null, o: Partial<Version> = {}): Version => ({ id: `v${n}`, number: n, status: 'approved', publishAt: publishAt ? J(publishAt) : null, ...o });
const live = (vs: Version[], at: string) => liveVersion(vs, J(at))?.id ?? null;

describe('liveVersion / timeline', () => {
  const vs = [V(1, '11-01T00:00:00'), V(2, '11-15T00:00:00'), V(3, '12-01T00:00:00')];
  it('公開日時ちょうどから公開、次の版の公開日時ちょうどで置き換わる(半開区間)', () => {
    expect(live(vs, '10-31T23:59:59')).toBeNull();
    expect(live(vs, '11-01T00:00:00')).toBe('v1');
    expect(live(vs, '11-14T23:59:59')).toBe('v1');
    expect(live(vs, '11-15T00:00:00')).toBe('v2');
    expect(live(vs, '12-31T00:00:00')).toBe('v3');
    expect(timeline(vs).map((i) => [i.versionId, i.from.slice(0, 10), i.to?.slice(0, 10) ?? null])).toEqual([['v1', '2026-10-31', '2026-11-14'], ['v2', '2026-11-14', '2026-11-30'], ['v3', '2026-11-30', null]]);
  });
  it('承認前(下書き・承認待ち)の版は公開日時が来ても公開されない。直前の版が続く', () => {
    const list = [V(1, '11-01T00:00:00'), V(2, '11-15T00:00:00', { status: 'submitted' })];
    expect(live(list, '11-20T00:00:00')).toBe('v1');
    expect(live([V(1, null)], '11-20T00:00:00')).toBeNull(); // 公開日時が無い版は公開されない
  });
  it('非公開日時が来たらその版は終わる。次の版が無ければ公開が途切れ、後の版が来れば再開する', () => {
    const list = [V(1, '11-01T00:00:00', { unpublishAt: J('11-10T00:00:00') }), V(2, '11-20T00:00:00')];
    expect(live(list, '11-09T23:59:59')).toBe('v1');
    expect(live(list, '11-10T00:00:00')).toBeNull();
    expect(live(list, '11-19T00:00:00')).toBeNull();
    expect(live(list, '11-20T00:00:00')).toBe('v2');
    // 次の版の公開より後の非公開日時は、次の版が先に置き換える
    const late = [V(1, '11-01T00:00:00', { unpublishAt: J('12-31T00:00:00') }), V(2, '11-20T00:00:00')];
    expect(timeline(late)[0]!.to).toBe(new Date(J('11-20T00:00:00')).toISOString());
  });
  it('非公開日時が公開日時以前の版は公開されない。同じ公開日時なら版番号の大きいほうだけ', () => {
    expect(live([V(1, '11-01T00:00:00', { unpublishAt: J('11-01T00:00:00') })], '11-05T00:00:00')).toBeNull();
    const same = [V(1, '11-01T00:00:00'), V(2, '11-01T00:00:00')];
    expect(live(same, '11-02T00:00:00')).toBe('v2');
    expect(timeline(same)).toHaveLength(1);
  });
  it('タイムゾーンの違う表記でも同じ時刻として扱う。不正な値・重複は例外', () => {
    expect(liveVersion([{ id: 'a', number: 1, status: 'approved', publishAt: '2026-11-01T00:00:00+09:00' }], '2026-10-31T15:00:00Z')?.id).toBe('a');
    expect(() => liveVersion([V(1, '11-01T00:00:00')], '2026-11-01T00:00:00')).toThrow(RangeError);
    expect(() => timeline([{ id: 'a', number: 1, status: 'approved', publishAt: '2026-11-01' }])).toThrow(RangeError);
    expect(() => timeline([V(1, '11-01T00:00:00'), { ...V(1, '11-02T00:00:00'), id: 'other' }])).toThrow('duplicate version number');
    expect(() => timeline([V(1, '11-01T00:00:00'), V(1, '11-02T00:00:00')])).toThrow('duplicate');
    expect(liveVersion([], J('11-01T00:00:00'))).toBeNull();
  });
});

describe('validateSchedule', () => {
  it('矛盾を種類ごとに返す: 同じ公開日時・非公開が先・公開が途切れる・承認されないまま公開日時が過ぎた', () => {
    expect(validateSchedule([V(1, '11-01T00:00:00'), V(2, '11-15T00:00:00')])).toEqual([]);
    expect(validateSchedule([V(1, '11-01T00:00:00'), V(2, '11-01T00:00:00')]).map((i) => i.code)).toEqual(['same_publish_time']);
    expect(validateSchedule([V(1, '11-05T00:00:00', { unpublishAt: J('11-01T00:00:00') })]).map((i) => i.code)).toEqual(['unpublish_before_publish']);
    const gap = validateSchedule([V(1, '11-01T00:00:00', { unpublishAt: J('11-10T00:00:00') }), V(2, '11-20T00:00:00')]);
    expect(gap.map((i) => [i.code, i.versionIds])).toEqual([['gap_after_unpublish', ['v1']]]);
    expect(gap[0]!.message).toContain('まで公開される版がありません');
    expect(validateSchedule([V(1, '11-01T00:00:00', { unpublishAt: J('11-10T00:00:00') })]).map((i) => i.code)).toEqual(['gap_after_unpublish']);
    const na = [V(1, '11-01T00:00:00'), V(2, '11-15T00:00:00', { status: 'submitted' })];
    expect(validateSchedule(na)).toEqual([]);
    expect(validateSchedule(na, J('11-14T00:00:00'))).toEqual([]);
    expect(validateSchedule(na, J('11-16T00:00:00')).map((i) => i.code)).toEqual(['publish_without_approval']);
  });
});

describe('diffFields / completeness', () => {
  it('追加・削除・変更(入れ子の値も JSON で比べる)。キーの順に左右されない', () => {
    const a = { name: 'A', price: 100, spec: { w: 1, h: 2 }, tags: ['x'] };
    const b = { price: 120, name: 'A', spec: { w: 1, h: 2 }, tags: ['x', 'y'], jan: '4901234567894' };
    expect(diffFields(a, b)).toEqual({ added: ['jan'], removed: [], changed: [{ field: 'price', from: 100, to: 120 }, { field: 'tags', from: ['x'], to: ['x', 'y'] }] });
    expect(diffFields({ a: 1 }, {})).toEqual({ added: [], removed: ['a'], changed: [] });
    expect(diffFields({}, {})).toEqual({ added: [], removed: [], changed: [] });
  });
  it('必須項目: null・空文字・空白・空配列は未入力。0 と false は入力済み', () => {
    const r = completeness({ name: 'A', jan: '', price: 0, stock: null, tags: [], flag: false, memo: '  ' }, ['name', 'jan', 'price', 'stock', 'tags', 'flag', 'memo', 'unset']);
    expect(r).toEqual({ missing: ['jan', 'stock', 'tags', 'memo', 'unset'], filled: 3, total: 8, percent: 37 });
    expect(completeness({}, [])).toEqual({ missing: [], filled: 0, total: 0, percent: 100 });
  });
});
