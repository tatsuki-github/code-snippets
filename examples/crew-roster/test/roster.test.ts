import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('割り当て', () => {
  it('規則どおりなら 201。休息が足りなければ 409 で理由を返し、保存しない', async () => {
    const w = await world();
    const c = await w.crew();
    expect((await w.duty(w.op, c, '2026-11-09T06:00:00', '2026-11-09T14:00:00')).status).toBe(201);
    const bad = await w.duty(w.op, c, '2026-11-09T18:00:00', '2026-11-10T02:00:00');
    expect(bad.status).toBe(409);
    expect(bad.body.error.details.violations).toMatchObject([{ rule: 'rest', detail: { restMin: 240, required: 660 } }]);
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM duties').get() as any).n).toBe(1);
    expect((await w.duty(w.op, c, '2026-11-10T01:00:00', '2026-11-10T08:00:00')).status).toBe(201); // ちょうど 11 時間
  });
  it('重なる勤務・1 勤務が長すぎる勤務は拒否', async () => {
    const w = await world();
    const c = await w.crew();
    await w.duty(w.op, c, '2026-11-09T06:00:00', '2026-11-09T14:00:00');
    expect((await w.duty(w.op, c, '2026-11-09T13:00:00', '2026-11-09T18:00:00')).body.error.details.violations[0].rule).toBe('overlap');
    expect((await w.duty(w.op, c, '2026-11-12T06:00:00', '2026-11-12T20:01:00')).body.error.details.violations[0].rule).toBe('duty_length');
    expect((await w.duty(w.op, c, '2026-11-13T10:00:00', '2026-11-13T09:00:00')).status).toBe(422);
  });
  it('例外は管理者だけが理由つきで認められ、記録に残る。例外のあとも他の違反は止める', async () => {
    const w = await world();
    const c = await w.crew();
    await w.duty(w.op, c, '2026-11-09T06:00:00', '2026-11-09T14:00:00');
    const args = ['2026-11-09T18:00:00', '2026-11-10T02:00:00'] as const;
    expect((await w.duty(w.op, c, ...args, { override: '欠員のため' })).status).toBe(403);
    const ok = await w.duty(w.admin, c, ...args, { override: '欠員のため' });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ overridden: true, violations: [{ rule: 'rest' }] });
    expect((w.db.prepare('SELECT override_reason FROM duties WHERE id = ?').get(ok.body.id) as any).override_reason).toBe('欠員のため');
    // 例外で入った違反は、無関係な離れた勤務の追加を止めない(新しく出る違反だけを見る)
    expect((await w.duty(w.op, c, '2026-11-14T06:00:00', '2026-11-14T14:00:00')).status).toBe(201);
  });
});

describe('期間の規則', () => {
  it('直近 28 日の乗務時間 100 時間: 100 時間ちょうどは可、超えると拒否', async () => {
    const w = await world();
    await w.admin.put('/api/rules', { windows: [{ days: 28, maxMin: 6000 }] }); // この試験では窓の規則だけを見る
    const c = await w.crew();
    for (let d = 1; d <= 20; d++) {
      const day = String(d).padStart(2, '0');
      const r = await w.duty(w.op, c, `2026-11-${day}T09:00:00`, `2026-11-${day}T17:00:00`, { minutes: 300 }); // 拘束 8 時間・乗務 5 時間
      expect(r.status).toBe(201);
    }
    const over = await w.duty(w.op, c, '2026-11-21T09:00:00', '2026-11-21T17:00:00', { minutes: 1 });
    expect(over.status).toBe(409);
    expect(over.body.error.details.violations[0]).toMatchObject({ rule: 'window_minutes', detail: { days: 28, minutes: 6001, max: 6000 } });
  });
  it('連続 7 日目と深夜勤務の回数。日をまたぐ勤務は 2 日分', async () => {
    const w = await world();
    await w.admin.put('/api/rules', { maxConsecutiveDays: 6, nightLimit: { days: 7, maxCount: 1 } });
    const c = await w.crew();
    expect((await w.duty(w.op, c, '2026-11-01T22:00:00', '2026-11-02T06:00:00')).status).toBe(201); // 夜勤 1 回目(11/1 と 11/2)
    for (const d of [3, 4, 5, 6]) await w.duty(w.op, c, `2026-11-0${d}T09:00:00`, `2026-11-0${d}T17:00:00`);
    // ここまでで 11/1〜11/6 の 6 日連続。7 日目は拒否
    const seventh = await w.duty(w.op, c, '2026-11-07T09:00:00', '2026-11-07T17:00:00');
    expect(seventh.body.error.details.violations[0]).toMatchObject({ rule: 'consecutive_days', detail: { days: 7 } });
    // 11/7 の夜勤は 7 日目の勤務(連続日数)であり、11/1〜11/7 の窓に夜勤が 2 回目(深夜の回数)でもある
    const second = await w.duty(w.op, c, '2026-11-07T22:00:00', '2026-11-08T06:00:00');
    expect(second.body.error.details.violations.map((x: any) => x.rule)).toEqual(['consecutive_days', 'night_count']);
    // 1 日あけた 11/8 の夜勤なら、窓(11/2〜11/8)に前の夜勤は入らず、連続も途切れている
    expect((await w.duty(w.op, c, '2026-11-08T22:00:00', '2026-11-09T06:00:00')).status).toBe(201);
    expect((await w.duty(w.op, c, '2026-11-20T22:00:00', '2026-11-21T06:00:00')).status).toBe(201); // 窓の外
  });
  it('削除すると違反が消える', async () => {
    const w = await world();
    const c = await w.crew();
    const a = await w.duty(w.op, c, '2026-11-09T06:00:00', '2026-11-09T14:00:00');
    const b = await w.duty(w.admin, c, '2026-11-09T18:00:00', '2026-11-10T02:00:00', { override: '欠員' });
    expect((await w.op.get(`/api/crew/${c}/month?month=2026-11`)).body.violations).toHaveLength(1);
    await w.op.delete(`/api/duties/${b.body.id}`);
    expect((await w.op.get(`/api/crew/${c}/month?month=2026-11`)).body.violations).toEqual([]);
    expect((await w.op.delete(`/api/duties/${b.body.id}`)).status).toBe(404);
    expect(a.status).toBe(201);
  });
});

describe('月次', () => {
  it('月は日本時間の暦。前月末の勤務との休息も判定し、月の一覧と乗務時間を返す。CSV', async () => {
    const w = await world();
    const c = await w.crew('山田機長'); await w.crew('鈴木副操縦士', 'first_officer');
    await w.duty(w.op, c, '2026-10-31T12:00:00', '2026-10-31T22:00:00', { minutes: 400 });
    await w.duty(w.admin, c, '2026-11-01T02:00:00', '2026-11-01T10:00:00', { minutes: 300, override: '欠員' }); // 休息 4 時間
    const m = (await w.op.get(`/api/crew/${c}/month?month=2026-11`)).body;
    expect(m.duties).toHaveLength(1);
    expect(m.flightMinutes).toBe(300);
    expect(m.violations).toMatchObject([{ rule: 'rest', detail: { restMin: 240 } }]);
    expect((await w.op.get(`/api/crew/${c}/month?month=2026-10`)).body.flightMinutes).toBe(400);
    const csv = (await w.op.get('/api/roster/summary.csv?month=2026-11')).body as string;
    expect(csv).toContain('山田機長,captain,1,300,1');
    expect(csv).toContain('鈴木副操縦士,first_officer,0,0,0');
    expect((await w.op.get(`/api/crew/${c}/month?month=2026-13`)).status).toBe(422);
  });
});

describe('規則の変更', () => {
  it('管理者だけ。不正な値は 422', async () => {
    const w = await world();
    expect((await w.op.put('/api/rules', { minRestMin: 600 })).status).toBe(403);
    expect((await w.admin.put('/api/rules', { daysOff: { days: 7, off: 8 } })).status).toBe(422);
    expect((await w.admin.put('/api/rules', { minRestMin: 600 })).body).toEqual({ minRestMin: 600 });
    expect((await w.op.get('/api/rules')).body).toEqual({ minRestMin: 600 });
  });
});
