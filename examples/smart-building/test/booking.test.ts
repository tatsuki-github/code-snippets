import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('予約', () => {
  it('時間が重なる予約は 409(重なる予約を返す)。終了と開始がちょうど同じなら重ならない', async () => {
    const w = await world();
    expect((await w.book(w.a, '2026-11-10', '10:00', '11:00', '定例')).status).toBe(201);
    const r = await w.book(w.b, '2026-11-10', '10:30', '11:30');
    expect(r.status).toBe(409); expect(r.body.error.details.conflicts[0]).toMatchObject({ start: '10:00', end: '11:00', title: '定例' });
    expect((await w.book(w.b, '2026-11-10', '11:00', '12:00')).status).toBe(201);
    expect((await w.book(w.b, '2026-11-10', '09:00', '10:00')).status).toBe(201);
    expect((await w.book(w.b, '2026-11-10', '09:30', '10:15')).status).toBe(409);
  });
  it('入力の誤り: 15 分単位・開館時間・4 時間まで・過去・90 日先まで・土日と祝日・存在しない会議室', async () => {
    const w = await world();
    const cases: [string, string, string][] = [['2026-11-10', '10:10', '11:00'], ['2026-11-10', '07:45', '09:00'], ['2026-11-10', '20:00', '21:15'], ['2026-11-10', '09:00', '13:15'], ['2026-11-10', '11:00', '10:00'],
      ['2026-11-06', '10:00', '11:00'], ['2027-02-08', '10:00', '11:00'], ['2026-11-14', '10:00', '11:00'], ['2026-11-23', '10:00', '11:00']];
    for (const [d, s, e] of cases) expect((await w.book(w.a, d, s, e)).status, `${d} ${s}-${e}`).toBe(422);
    expect((await w.book(w.a, '2027-02-05', '10:00', '11:00')).status).toBe(201); // 90 日先(2027-02-07)の手前
    expect((await w.book(w.a, '2026-11-10', '09:00', '13:00')).status).toBe(201); // ちょうど 4 時間
    expect((await w.book(w.a, '2026-11-12', '10:00', '11:00', 'x', 999)).status).toBe(404);
    expect((await w.a.post('/api/rooms', { name: 'x', floor: 1, capacity: 1 })).status).toBe(403);
    expect((await w.admin.post('/api/rooms', { name: '会議室A', floor: 1, capacity: 1 })).status).toBe(409);
  });
  it('空き時間: 開館時間のうち予約のない区間。休館日は空', async () => {
    const w = await world();
    await w.book(w.a, '2026-11-10', '10:00', '11:00'); await w.book(w.a, '2026-11-10', '11:00', '12:00'); await w.book(w.a, '2026-11-10', '13:00', '14:30');
    expect((await w.a.get(`/api/rooms/${w.room}/availability?date=2026-11-10`)).body.free).toEqual([{ start: '08:00', end: '10:00' }, { start: '12:00', end: '13:00' }, { start: '14:30', end: '21:00' }]);
    expect((await w.a.get(`/api/rooms/${w.room}/availability?date=2026-11-14`)).body.free).toEqual([]);
    expect((await w.a.get(`/api/rooms/${w.room}/availability?date=bad`)).status).toBe(422);
  });
  it('取り消しは本人か管理者。終了した予約・取消済みは不可。変更は監査ログに残る', async () => {
    const w = await world();
    const id = (await w.book(w.a, '2026-11-10', '10:00', '11:00')).body.id;
    expect((await w.b.delete(`/api/reservations/${id}`)).status).toBe(403);
    expect((await w.admin.delete(`/api/reservations/${id}`)).status).toBe(200);
    expect((await w.a.delete(`/api/reservations/${id}`)).status).toBe(409);
    expect((await w.book(w.b, '2026-11-10', '10:00', '11:00')).status).toBe(201); // 取り消した枠は空く
    const today = (await w.book(w.a, '2026-11-09', '08:00', '09:00')).body.id; // 09:00 の時点で終了している
    expect((await w.a.delete(`/api/reservations/${today}`)).status).toBe(409);
    expect((await w.a.delete('/api/reservations/999')).status).toBe(404);
    expect((w.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE table_name = 'reservations'").get() as any).n).toBe(1);
  });
});

describe('定例(繰り返し)', () => {
  it('毎週 月・水の定例: 祝日(11/23)は飛ばす', async () => {
    const w = await world();
    const r = await w.series(w.a, { freq: 'weekly', byWeekday: [1, 3], start: '2026-11-09', until: '2026-12-02' });
    expect(r.status).toBe(201); expect(r.body.created).toBe(7);
    expect((await w.list()).map((x) => x.date)).toEqual(['2026-11-09', '2026-11-11', '2026-11-16', '2026-11-18', '2026-11-25', '2026-11-30', '2026-12-02']);
    expect((await w.series(w.a, { freq: 'weekly', byWeekday: [6], start: '2026-11-14', until: '2026-11-28' })).status).toBe(422); // 土曜は休館 = 予約できる日がない
  });
  it('重なる日があれば既定は全体を取り消す(409、日付つき)。skip なら重なる日だけ除く', async () => {
    const w = await world();
    await w.book(w.b, '2026-11-11', '10:30', '11:30', 'Bの打合せ');
    const rule = { freq: 'weekly', byWeekday: [1, 3], start: '2026-11-09', until: '2026-11-18' };
    const f = await w.series(w.a, rule);
    expect(f.status).toBe(409); expect(f.body.error.details.conflicts).toEqual([{ date: '2026-11-11', with: 'Bの打合せ' }]);
    expect(await w.list()).toHaveLength(1); // B の予約だけ。定例は残らない
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM series').get() as any).n).toBe(0);
    const s = await w.series(w.a, rule, { onConflict: 'skip' });
    expect(s.body).toMatchObject({ created: 3, skipped: [{ date: '2026-11-11', with: 'Bの打合せ' }] });
  });
  it('毎週月曜・終了なし: 予約できる範囲(90 日先)まで作り、日付が進んだらバッチで延ばす。取り消した回は作り直さない', async () => {
    const w = await world();
    const r = await w.series(w.a, { freq: 'weekly', byWeekday: [1], start: '2026-11-09' });
    expect(r.body.created).toBe(11); // 11/9〜2/1 の月曜 13 回 − 祝日(11/23・1/11)
    w.clock.set('2026-12-09T09:00:00');
    const dec14 = (await w.list()).find((x) => x.date === '2026-12-14')!;
    expect((await w.a.delete(`/api/reservations/${dec14.id}`)).status).toBe(200);
    expect((await w.a.post('/api/jobs/extend-series', {})).status).toBe(403);
    const e = await w.admin.post('/api/jobs/extend-series', {});
    expect(e.body.series).toEqual([{ seriesId: r.body.id, created: 5, conflicts: 0 }]); // 2/8・2/15・2/22・3/1・3/8
    expect((await w.admin.post('/api/jobs/extend-series', {})).body.series[0].created).toBe(0); // 何度流しても同じ
    // 12/9 以降: 作成時の 11 件のうち 12/7 以前の 4 件(11/9・11/16・11/30・12/7)を除いた 7 件から 12/14 を取消した 6 件 + 延長の 5 件
    expect((await w.list()).filter((x) => x.date >= '2026-12-09')).toHaveLength(6 + 5);
  });
  it('定例を止める: 今日より後の予約を取り消し、以後は作らない。他の人は止められない', async () => {
    const w = await world();
    const r = await w.series(w.a, { freq: 'weekly', byWeekday: [1], start: '2026-11-09', count: 4 }); // 11/9・11/16・11/23(祝)・11/30 のうち祝日を除く 3 回
    expect(r.body.created).toBe(3);
    expect((await w.b.delete(`/api/series/${r.body.id}`)).status).toBe(403);
    w.clock.set('2026-11-10T09:00:00');
    expect((await w.a.delete(`/api/series/${r.body.id}`)).body.cancelled).toBe(2); // 11/16・11/30(11/9 は過去)
    expect((await w.a.delete(`/api/series/${r.body.id}`)).status).toBe(409);
    expect((await w.admin.post('/api/jobs/extend-series', {})).body.series).toEqual([]);
    expect((await w.list()).map((x) => x.date)).toEqual(['2026-11-09']);
  });
  it('不正な繰り返しの規則は 422', async () => {
    const w = await world();
    expect((await w.series(w.a, { freq: 'monthly', start: '2026-11-09' })).status).toBe(422); // 日付指定も第 n 曜日も無い
    expect((await w.series(w.a, { freq: 'weekly', start: '2026-11-09', until: '2026-12-01', count: 3 })).status).toBe(422);
    expect((await w.series(w.a, { freq: 'weekly', start: '2026-11-02' })).status).toBe(422); // 過去から
  });
});

describe('チェックインと解放', () => {
  it('開始の 10 分前から 10 分後までチェックインできる。来ない予約は 10 分を過ぎたら解放され、他の人が予約できる', async () => {
    const w = await world();
    const first = (await w.book(w.a, '2026-11-09', '10:00', '11:00')).body.id;
    const second = (await w.book(w.a, '2026-11-09', '13:00', '14:00')).body.id;
    w.clock.set('2026-11-09T09:40:00');
    expect((await w.a.post(`/api/reservations/${first}/check-in`, {})).status).toBe(422);
    w.clock.set('2026-11-09T09:50:00');
    expect((await w.b.post(`/api/reservations/${first}/check-in`, {})).status).toBe(403);
    expect((await w.a.post(`/api/reservations/${first}/check-in`, {})).body.status).toBe('checked_in');
    w.clock.set('2026-11-09T13:10:00');
    expect((await w.admin.post('/api/jobs/release-no-shows', {})).body.released).toBe(0); // ちょうど 10 分はまだ猶予内
    w.clock.set('2026-11-09T13:11:00');
    expect((await w.a.post('/api/jobs/release-no-shows', {})).status).toBe(403);
    expect((await w.admin.post('/api/jobs/release-no-shows', {})).body.released).toBe(1);
    expect((await w.a.post(`/api/reservations/${second}/check-in`, {})).status).toBe(409);
    expect((await w.book(w.b, '2026-11-09', '13:00', '14:00')).status).toBe(201); // 解放された枠
    expect((await w.list('2026-11-09', '2026-11-09')).map((x) => x.status).sort()).toEqual(['booked', 'checked_in', 'released']);
    expect((await w.a.post(`/api/reservations/${first}/check-in`, {})).status).toBe(409); // チェックイン済み
  });
});
