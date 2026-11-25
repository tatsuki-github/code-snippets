import { describe, expect, it } from 'vitest';
import { assessLogin, haversineKm, notifyText, type GeoPoint, type LoginEvent } from './loginRisk';

const TOKYO = { lat: 35.6762, lon: 139.6503, country: 'JP' };
const OSAKA = { lat: 34.6937, lon: 135.5023, country: 'JP' };
const YOKOHAMA = { lat: 35.4437, lon: 139.638, country: 'JP' };
const LONDON = { lat: 51.5072, lon: -0.1276, country: 'GB' };
const SEOUL = { lat: 37.5665, lon: 126.978, country: 'KR' };
const H = 3_600_000;
const T0 = Date.UTC(2026, 3, 1, 1, 0); // 日本時間 10:00
const ok = (at: number, geo: GeoPoint = TOKYO, deviceId = 'd1'): LoginEvent => ({ at, ip: '203.0.113.1', geo, deviceId, success: true });

describe('loginRisk', () => {
  it('距離の計算（東京〜大阪 約 400 km、東京〜ロンドン 約 9,560 km）', () => {
    expect(Math.round(haversineKm(TOKYO, OSAKA))).toBeGreaterThan(390);
    expect(Math.round(haversineKm(TOKYO, OSAKA))).toBeLessThan(410);
    expect(Math.round(haversineKm(TOKYO, LONDON) / 10) * 10).toBe(9560);
    expect(haversineKm(TOKYO, TOKYO)).toBe(0);
  });
  it('ふだんどおりなら allow', () => {
    const r = assessLogin(ok(T0 + 24 * H), [ok(T0)]);
    expect(r).toEqual({ decision: 'allow', score: 0, signals: [] });
  });
  it('東京から 1 時間後にロンドン: 不可能な移動・初めての国で step_up 以上', () => {
    const r = assessLogin(ok(T0 + H, LONDON), [ok(T0)]);
    expect(r.signals.map((s) => s.code)).toEqual(['impossible_travel', 'new_country']);
    expect(r.decision).toBe('block');
    expect(r.signals[0]!.detail).toMatch(/9\d{3} km を 1\.0 時間で移動.*JP → 今回 GB/);
  });
  it('飛行機で行ける時間なら不可能な移動にしない（東京→ロンドン 14 時間後）', () => {
    const r = assessLogin(ok(T0 + 14 * H, LONDON), [ok(T0)]);
    expect(r.signals.map((s) => s.code)).toEqual(['new_country']);
    expect(r.decision).toBe('allow');
  });
  it('近い移動は GeoIP の誤差として判定しない（東京→横浜 5 分後）', () => {
    expect(assessLogin(ok(T0 + 5 * 60_000, YOKOHAMA), [ok(T0)]).signals).toEqual([]);
  });
  it('新幹線より速い国内の移動は検出（東京→大阪 10 分後）。誤差の分を差し引く', () => {
    expect(assessLogin(ok(T0 + 10 * 60_000, OSAKA), [ok(T0)]).signals.map((s) => s.code)).toEqual(['impossible_travel']);
    // 誤差が大きいと申告された位置なら、その分を差し引いて判定しない
    expect(assessLogin(ok(T0 + 10 * 60_000, { ...OSAKA, accuracyKm: 400 }), [ok(T0)]).signals).toEqual([]);
  });
  it('直前の成功ログインと比べる（失敗したログインの位置は使わない）', () => {
    const hist = [ok(T0), { ...ok(T0 + H, SEOUL), success: false }];
    expect(assessLogin(ok(T0 + 2 * H), hist).signals.map((s) => s.code)).toEqual([]);
  });
  it('初めての端末・端末不明・多い失敗・匿名化の経路', () => {
    const fails = Array.from({ length: 6 }, (_, i): LoginEvent => ({ at: T0 + 10 * 60_000 + i * 1000, ip: '198.51.100.9', success: false }));
    const r = assessLogin({ ...ok(T0 + 20 * 60_000, TOKYO, 'd9'), anonymizer: true }, [ok(T0), ...fails]);
    expect(r.signals.map((s) => s.code)).toEqual(['new_device', 'many_failures', 'anonymizer']);
    expect(r).toMatchObject({ score: 70, decision: 'step_up' });
    expect(assessLogin({ ...ok(T0 + H), deviceId: null }, [ok(T0)]).signals[0]!.code).toBe('new_device');
  });
  it('初回のログインは比べる材料が無いことだけを示す', () => {
    expect(assessLogin(ok(T0, LONDON), [])).toMatchObject({ decision: 'allow', signals: [{ code: 'first_login' }] });
  });
  it('ふだんログインしない時間帯（利用者のタイムゾーンで）', () => {
    const hist = Array.from({ length: 20 }, (_, i) => ok(T0 - i * 24 * H)); // 毎日 10 時
    const night = Date.UTC(2026, 3, 1, 18, 30); // 日本時間 3:30
    const r = assessLogin(ok(night), hist, { quietHours: [1, 5] });
    expect(r.signals.map((s) => s.code)).toEqual(['unusual_hour']);
    expect(r.signals[0]!.detail).toContain('3 時台');
    expect(assessLogin(ok(night), hist, { quietHours: [1, 5], timeZone: 'Europe/London' }).signals).toEqual([]);
  });
  it('通知文', () => {
    const r = assessLogin(ok(T0 + H, LONDON), [ok(T0)]);
    const t = notifyText(r, new Date(T0 + H));
    expect(t.split('\n')[0]).toBe('2026/04/01 11:00 に、ふだんと異なる状況でのログインがありました。');
    expect(t).toContain('・初めての国: GB');
  });
});
