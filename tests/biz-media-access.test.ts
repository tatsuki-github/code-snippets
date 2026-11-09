import { describe, expect, it } from 'vitest';
import { access, acquireSlot, canPlay, type Content, type Grant, type Session } from '../scripts/catalog/biz-library/mediaAccess';

const movie: Content = { id: 'm1', plans: ['premium'] };
const T = (s: string) => `${s}+09:00`;

describe('access', () => {
  it('権利が無ければ no_grant。購入は永続', () => {
    expect(access([], movie, T('2026-11-09T10:00:00'))).toEqual({ allowed: false, reason: 'no_grant' });
    const g: Grant[] = [{ id: 'p', kind: 'purchase', contentId: 'm1', at: T('2026-11-01T10:00:00') }];
    expect(access(g, movie, T('2035-01-01T00:00:00'))).toEqual({ allowed: true, via: { grantId: 'p', kind: 'purchase', until: null } });
    expect(access(g, movie, T('2026-11-01T09:59:59'))).toMatchObject({ allowed: false, reason: 'expired' }); // 購入前
    expect(access(g, { id: 'other' }, T('2026-11-09T10:00:00'))).toMatchObject({ reason: 'no_grant' });
  });
  it('レンタル: 購入から windowDays、再生を始めたら playHours。短いほうが終わり', () => {
    const base = { id: 'r', kind: 'rental' as const, contentId: 'm1', at: T('2026-11-01T10:00:00'), windowDays: 14, playHours: 48 };
    expect(access([base], movie, T('2026-11-15T09:59:59'))).toMatchObject({ allowed: true, via: { until: '2026-11-15T01:00:00.000Z' } });
    expect(access([base], movie, T('2026-11-15T10:00:00'))).toMatchObject({ allowed: false, reason: 'expired' });
    const started = { ...base, firstPlayAt: T('2026-11-05T20:00:00') };
    expect(access([started], movie, T('2026-11-07T19:59:59')).allowed).toBe(true);
    expect(access([started], movie, T('2026-11-07T20:00:00'))).toMatchObject({ allowed: false, reason: 'expired' });
    // 視聴期間の終わり間際に再生を始めたら、視聴期間のほうで切れる
    const late = { ...base, firstPlayAt: T('2026-11-14T20:00:00') };
    expect(access([late], movie, T('2026-11-15T09:59:59')).allowed).toBe(true);
    expect(access([late], movie, T('2026-11-15T10:00:00')).allowed).toBe(false);
  });
  it('canPlay: レンタルの初回再生だけ startsRental を返す。見放題が有効なら記録しない', () => {
    const rental: Grant = { id: 'r', kind: 'rental', contentId: 'm1', at: T('2026-11-01T10:00:00'), windowDays: 14, playHours: 48 };
    // 初回の再生: 期限は「再生から 48 時間」(購入から 14 日ではない)
    expect(canPlay([rental], movie, T('2026-11-02T10:00:00'))).toMatchObject({ allowed: true, startsRental: 'r', via: { until: '2026-11-04T01:00:00.000Z' } });
    // 視聴期間の終わり間際なら視聴期間のほう
    expect(canPlay([rental], movie, T('2026-11-15T09:00:00'))).toMatchObject({ startsRental: 'r', via: { until: '2026-11-15T01:00:00.000Z' } });
    expect(canPlay([{ ...rental, firstPlayAt: T('2026-11-02T10:00:00') }], movie, T('2026-11-03T10:00:00')).startsRental).toBeUndefined();
    const sub: Grant = { id: 's', kind: 'subscription', plan: 'premium', from: T('2026-10-15T00:00:00'), until: T('2026-11-15T00:00:00') };
    const r = canPlay([rental, sub], movie, T('2026-11-02T10:00:00'));
    expect(r).toMatchObject({ allowed: true, via: { kind: 'subscription' } });
    expect((r as any).startsRental).toBeUndefined();
  });
  it('見放題: プランに含まれる作品だけ。更新の失敗は猶予日数まで。プラン外は no_grant', () => {
    const sub: Grant = { id: 's', kind: 'subscription', plan: 'premium', from: T('2026-10-15T00:00:00'), until: T('2026-11-15T00:00:00'), graceDays: 3 };
    expect(access([sub], movie, T('2026-11-17T23:59:59')).allowed).toBe(true);
    expect(access([sub], movie, T('2026-11-18T00:00:00'))).toMatchObject({ allowed: false, reason: 'expired' });
    expect(access([sub], { id: 'm2', plans: ['basic'] }, T('2026-11-16T00:00:00'))).toMatchObject({ reason: 'no_grant' });
  });
  it('複数の権利: 永続 > 期限が遅い > 種類の優先。返金済みは使えず、他に無ければ revoked', () => {
    const rental: Grant = { id: 'r', kind: 'rental', contentId: 'm1', at: T('2026-11-01T10:00:00'), windowDays: 14, playHours: 48 };
    const sub: Grant = { id: 's', kind: 'subscription', plan: 'premium', from: T('2026-10-15T00:00:00'), until: T('2026-12-15T00:00:00') };
    const buy: Grant = { id: 'p', kind: 'purchase', contentId: 'm1', at: T('2026-11-02T10:00:00') };
    const at = T('2026-11-09T10:00:00');
    expect(access([rental, sub], movie, at)).toMatchObject({ via: { grantId: 's' } });
    // 未再生のレンタルのほうが期限が遅くても、見放題で見られるなら使わない。再生を始めたレンタルは期限の遅いほうを採る
    const subShort: Grant = { ...sub, until: T('2026-11-10T00:00:00') };
    expect(access([rental, subShort], movie, at)).toMatchObject({ via: { grantId: 's' } });
    expect(access([{ ...rental, firstPlayAt: T('2026-11-09T09:00:00') }, subShort], movie, at)).toMatchObject({ via: { grantId: 'r' } });
    expect(access([rental, sub, buy], movie, at)).toMatchObject({ via: { grantId: 'p', until: null } });
    const refunded = { ...buy, revokedAt: T('2026-11-05T00:00:00') };
    expect(access([refunded], movie, at)).toEqual({ allowed: false, reason: 'revoked' });
    expect(access([refunded, rental], movie, at)).toMatchObject({ via: { grantId: 'r' } });
    expect(access([refunded], movie, T('2026-11-04T00:00:00')).allowed).toBe(true); // 返金の前は見られた
  });
  it('公開期間と贈答の期限', () => {
    const c: Content = { id: 'm1', publishedAt: T('2026-12-01T00:00:00'), unpublishedAt: T('2027-01-01T00:00:00') };
    const gift: Grant = { id: 'g', kind: 'gift', contentId: 'm1', from: T('2026-11-01T00:00:00'), until: T('2027-06-01T00:00:00') };
    expect(access([gift], c, T('2026-11-30T23:59:59'))).toEqual({ allowed: false, reason: 'not_published' });
    expect(access([gift], c, T('2026-12-01T00:00:00')).allowed).toBe(true);
    expect(access([gift], c, T('2027-01-01T00:00:00'))).toEqual({ allowed: false, reason: 'unpublished' });
  });
  it('時刻にタイムゾーンが無い・不正な値・不正なレンタル設定は例外', () => {
    expect(() => access([], movie, '2026-11-09T10:00:00')).toThrow(RangeError); // タイムゾーン無し
    expect(() => access([], movie, 'x')).toThrow(RangeError);
    const bad: Grant = { id: 'r', kind: 'rental', contentId: 'm1', at: T('2026-11-01T10:00:00'), windowDays: 0, playHours: 48 };
    expect(() => access([bad], movie, T('2026-11-02T00:00:00'))).toThrow(RangeError);
  });
});

describe('acquireSlot', () => {
  const o = { limit: 2, ttlMs: 60_000 };
  const S = (id: string, deviceId: string, lastBeatAt: number): Session => ({ id, deviceId, lastBeatAt });
  it('上限まで取れて、超えたら断る。断るときは古い順の一覧を返す', () => {
    const r1 = acquireSlot([S('a', 'tv', 1000), S('b', 'phone', 2000)], { sessionId: 'c', deviceId: 'pc' }, 3000, o);
    expect(r1).toEqual({ ok: false, reason: 'limit', active: [S('a', 'tv', 1000), S('b', 'phone', 2000)] });
  });
  it('心拍が止まった枠は ttl で空く。同じセッションは更新、同じ端末の別セッションは置き換え', () => {
    const base = [S('a', 'tv', 1000), S('b', 'phone', 2000)];
    const r = acquireSlot(base, { sessionId: 'c', deviceId: 'pc' }, 61_000, o);
    expect(r.ok && r.sessions.map((s) => s.id)).toEqual(['b', 'c']); // a は 60 秒以上心拍なし
    const beat = acquireSlot(base, { sessionId: 'a', deviceId: 'tv' }, 4000, o);
    expect(beat.ok && beat.sessions.find((s) => s.id === 'a')!.lastBeatAt).toBe(4000);
    const replace = acquireSlot(base, { sessionId: 'a2', deviceId: 'tv' }, 4000, o);
    expect(replace.ok && replace.sessions.map((s) => s.id).sort()).toEqual(['a2', 'b']);
    expect(replace.ok && replace.evicted.map((s) => s.id)).toEqual(['a']);
  });
  it('evictOldest: 最も古い枠を外して取る。不正な上限は例外', () => {
    const r = acquireSlot([S('a', 'tv', 1000), S('b', 'phone', 2000)], { sessionId: 'c', deviceId: 'pc' }, 3000, { ...o, evictOldest: true });
    expect(r.ok && r.sessions.map((s) => s.id).sort()).toEqual(['b', 'c']);
    expect(r.ok && r.evicted.map((s) => s.id)).toEqual(['a']);
    expect(() => acquireSlot([], { sessionId: 'a', deviceId: 'd' }, 0, { limit: 0, ttlMs: 1 })).toThrow(RangeError);
    expect(() => acquireSlot([], { sessionId: 'a', deviceId: 'd' }, 0, { limit: 1, ttlMs: 0 })).toThrow(RangeError);
  });
});
