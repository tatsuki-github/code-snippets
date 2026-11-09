import { describe, expect, it } from 'vitest';
import { world } from './helpers';

const times = (r: any) => r.body.departures.map((d: any) => `${d.date} ${d.time} ${d.tripId}`);

describe('取り込み', () => {
  it('25:10 のような 24 時超の時刻を受ける。誤りが 1 行でもあれば全体を取り込まず行番号つきで返す', async () => {
    const w = await world();
    expect((await w.op.post('/api/timetables/import', { csv: w.standard })).body).toEqual({ trips: 5 });
    const bad = await w.op.post('/api/timetables/import', { csv: w.csv(['x1,本線,weekday,1,A,10:00', 'x1,本線,weekday,2,B,9:50', 'x2,本線,weekday,1,Z,10:00', 'x3,本線,midweek,1,A,10:00', 'x4,本線,weekday,1,A,48:00', 'x5,本線,weekday,1,A,10:00']) });
    expect(bad.status).toBe(422);
    expect(bad.body.error.details.errors.map((e: any) => e.line)).toEqual([3, 4, 5, 6, 7]);
    expect(bad.body.error.details.errors[0].message).toContain('戻っています');
    expect((await w.op.post('/api/timetables/import', { csv: w.csv(['w1,本線,weekday/saturday,1,A,5:10', 'w1,本線,weekday/saturday,2,B,5:20']) })).status).toBe(422); // 取り込み済みの便
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM trips').get() as any).n).toBe(5);
  });
});

describe('次の発車', () => {
  it('0:10 の時点で、前日(平日)の運行日の続きの 24:20 発が出る。終点の停留所は発車なし', async () => {
    const w = await world();
    await w.op.post('/api/timetables/import', { csv: w.standard });
    // 2026-11-10(火) 0:10。運行日 11/9(月)の平日ダイヤの 24:20 → 0:20
    expect(times(await w.op.get('/api/stops/A/next?date=2026-11-10&time=00:10&count=3'))).toEqual(['2026-11-10 00:20 w3', '2026-11-10 05:10 w1', '2026-11-10 23:50 w2']);
    expect((await w.op.get('/api/stops/C/next?date=2026-11-10&time=00:10')).body.departures).toEqual([]);
    expect((await w.op.get('/api/stops/B/next?date=2026-11-10&time=00:10&count=1')).body.departures[0]).toMatchObject({ dest: '駅C', time: '00:30' });
  });
  it('日曜の 0:30 は土曜ダイヤの続き、月曜の 0:30 は日曜(休日)ダイヤの続き', async () => {
    const w = await world();
    await w.op.post('/api/timetables/import', { csv: w.standard });
    // 2026-11-15(日) 0:10: 運行日 11/14(土)の土曜ダイヤ(w3 の 24:20)。同日の日曜の運行日は休日ダイヤ(h1 6:00)
    expect(times(await w.op.get('/api/stops/A/next?date=2026-11-15&time=00:10&count=2'))).toEqual(['2026-11-15 00:20 w3', '2026-11-15 06:00 h1']);
    // 2026-11-16(月) 0:10: 運行日 11/15(日)は休日ダイヤの 25:10 → 1:10
    expect(times(await w.op.get('/api/stops/A/next?date=2026-11-16&time=00:10&count=2'))).toEqual(['2026-11-16 01:10 h2', '2026-11-16 05:10 w1']);
  });
  it('祝日は休日ダイヤ。臨時ダイヤで上書きできる(年末年始)', async () => {
    const w = await world();
    await w.op.post('/api/timetables/import', { csv: w.standard });
    expect(times(await w.op.get('/api/stops/A/next?date=2026-11-23&time=05:00&count=1'))).toEqual(['2026-11-23 06:00 h1']); // 勤労感謝の日
    expect(times(await w.op.get('/api/stops/A/next?date=2026-12-29&time=05:00&count=1'))).toEqual(['2026-12-29 05:10 w1']);
    await w.op.put('/api/day-overrides', { date: '2026-12-29', dayType: 'holiday', note: '年末年始ダイヤ' });
    expect(times(await w.op.get('/api/stops/A/next?date=2026-12-29&time=05:00&count=1'))).toEqual(['2026-12-29 06:00 h1']);
  });
  it('日時を省くと現在(日本時間)。片方だけの指定・不正な時刻・未登録の停留所は 4xx', async () => {
    const w = await world('2026-11-10T00:10:00');
    await w.op.post('/api/timetables/import', { csv: w.standard });
    expect(times(await w.op.get('/api/stops/A/next?count=1'))).toEqual(['2026-11-10 00:20 w3']);
    expect((await w.op.get('/api/stops/A/next?date=2026-11-10')).status).toBe(422);
    expect((await w.op.get('/api/stops/A/next?date=2026-11-10&time=25:00')).status).toBe(422);
    expect((await w.op.get('/api/stops/Z/next?date=2026-11-10&time=10:00')).status).toBe(404);
  });
});

describe('終電', () => {
  it('運行日の最も遅い発車を、暦の日付と時刻で返す。ダイヤのない運行日は null', async () => {
    const w = await world();
    await w.op.post('/api/timetables/import', { csv: w.standard });
    const r = await w.op.get('/api/stops/A/last?date=2026-11-09');
    expect(r.body).toMatchObject({ dayType: 'weekday', last: { tripId: 'w3', date: '2026-11-10', time: '00:20' } });
    expect((await w.op.get('/api/stops/A/last?date=2026-11-15')).body.last).toMatchObject({ tripId: 'h2', date: '2026-11-16', time: '01:10' });
    expect((await w.op.get('/api/stops/A/last?date=2026-11-09&route=支線')).body.last).toBeNull();
    expect((await w.op.get('/api/stops/A/last')).status).toBe(422);
  });
});
