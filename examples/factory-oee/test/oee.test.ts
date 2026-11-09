import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('OEE', () => {
  it('480 分・停止 60 分・理想 30 秒・700 個・良品 665: 稼働率 0.875・性能 0.8333・良品率 0.95・OEE 0.6927', async () => {
    const w = await world(); const m = await w.machine();
    expect((await w.down(m, '09:00', '10:00')).status).toBe(201);
    await w.prod(m, 700, 665);
    const r = (await w.op.get('/api/oee?date=2026-11-09')).body;
    expect(r.machines[0]).toMatchObject({ plannedMin: 480, downtimeMin: 60, availability: 0.875, performance: 0.8333, quality: 0.95, oee: 0.6927, reported: true });
  });
  it('計画停止(昼休み)と重なる停止は二重に数えない。稼働計画の外の停止は切り取る', async () => {
    const w = await world(); const m = await w.machine();
    await w.down(m, '11:30', '13:30', '段取り替え'); // 昼休み 12-13 と重なる: 停止としては 11:30-12:00 + 13:00-13:30 の 60 分
    await w.down(m, '07:00', '08:30', '朝の立ち上げ'); // 08:00 より前は切り取って 30 分
    await w.prod(m, 100, 100);
    expect((await w.op.get('/api/oee?date=2026-11-09')).body.machines[0]).toMatchObject({ plannedMin: 480, downtimeMin: 90 });
  });
  it('ライン OEE は率の平均ではなく、時間と個数の合計から求める(重い品種の影響を正しく反映)', async () => {
    const w = await world(); const a = await w.machine('M1'); const b = await w.machine('M2', { idealCycleSec: 60 });
    await w.down(a, '09:00', '10:00'); await w.prod(a, 700, 665); await w.prod(b, 400, 400);
    const r = (await w.op.get('/api/oee?date=2026-11-09')).body;
    // 負荷 960・停止 60 → 稼働率 0.9375、理想 350+400=750 分 ÷ 稼働 900 分 = 0.8333、良品率 (665×30+400×60)/(700×30+400×60) = 0.9767
    expect(r.lines).toEqual([{ line: 'A', availability: 0.9375, performance: 0.8333, quality: 0.9767, oee: 0.763 }]);
    expect(r.machines[1]).toMatchObject({ availability: 1, performance: 0.8333, quality: 1, oee: 0.8333 });
  });
  it('生産の報告がない設備は oee を null(0 にしない)。その設備はライン集計に入れない', async () => {
    const w = await world(); const a = await w.machine('M1'); await w.machine('M2'); await w.prod(a, 700, 700);
    const r = (await w.op.get('/api/oee?date=2026-11-09')).body;
    expect(r.machines[1]).toMatchObject({ reported: false, oee: null }); expect(r.lines[0].oee).toBeGreaterThan(0);
    expect((await w.op.get('/api/oee?date=2026-11-08')).body.lines[0].oee).toBeNull();
  });
  it('性能稼働率が 1 を超えるデータ(理想サイクルが遅すぎる・数え間違い)は performanceOver で知らせる', async () => {
    const w = await world(); const m = await w.machine();
    await w.prod(m, 1200, 1200); // 理想 30 秒 × 1200 = 600 分 > 稼働 480 分
    expect((await w.op.get('/api/oee?date=2026-11-09')).body.machines[0]).toMatchObject({ performance: 1.25, performanceOver: true });
  });
});

describe('記録の検証と権限', () => {
  it('停止: 同じ設備で重なると 409(接するのは可)。終了が開始以前・未来は 422', async () => {
    const w = await world(); const m = await w.machine(); const other = await w.machine('M2');
    expect((await w.down(m, '09:00', '10:00')).status).toBe(201);
    expect((await w.down(m, '09:30', '10:30')).status).toBe(409);
    expect((await w.down(m, '10:00', '10:30')).status).toBe(201);
    expect((await w.down(other, '09:30', '10:30')).status).toBe(201); // 別の設備は別
    expect((await w.down(m, '11:00', '10:00')).status).toBe(422);
    expect((await w.down(m, '17:00', '19:00')).status).toBe(422); // 現在 18:00 より未来
    expect((await w.down(999, '09:00', '10:00')).status).toBe(404);
  });
  it('生産実績: 良品が総数超過・未来の日付・不正な日付は 422。同じ日は上書き(監査ログに残る)', async () => {
    const w = await world(); const m = await w.machine();
    expect((await w.prod(m, 10, 11)).status).toBe(422); expect((await w.prod(m, 10, 10, '2026-11-10')).status).toBe(422); expect((await w.prod(m, 10, 10, '2026-02-30')).status).toBe(422);
    await w.prod(m, 100, 90); await w.prod(m, 120, 110);
    const log = w.db.prepare("SELECT old_values, new_values FROM audit_log WHERE table_name = 'production'").get() as any;
    expect(JSON.parse(log.old_values).total).toBe(100); expect(JSON.parse(log.new_values).total).toBe(120);
  });
  it('設備の登録は管理者だけ。計画停止が稼働計画の外・終業が始業以前・同名は拒否', async () => {
    const w = await world();
    expect((await w.op.post('/api/machines', { name: 'x', line: 'A', idealCycleSec: 30, shiftStart: '08:00', shiftEnd: '17:00' })).status).toBe(403);
    expect((await w.admin.post('/api/machines', { name: 'x', line: 'A', idealCycleSec: 30, shiftStart: '08:00', shiftEnd: '17:00', breaks: [{ start: '16:00', end: '18:00' }] })).status).toBe(422);
    expect((await w.admin.post('/api/machines', { name: 'x', line: 'A', idealCycleSec: 30, shiftStart: '17:00', shiftEnd: '08:00' })).status).toBe(422);
    await w.machine('M1'); expect((await w.admin.post('/api/machines', { name: 'M1', line: 'A', idealCycleSec: 30, shiftStart: '08:00', shiftEnd: '17:00' })).status).toBe(409);
  });
  it('停止の理由別パレート(期間)と CSV', async () => {
    const w = await world(); const m = await w.machine();
    await w.down(m, '09:00', '10:00', '故障'); await w.down(m, '10:00', '10:40', '段取り替え'); await w.down(m, '14:00', '14:20', '段取り替え');
    const p = (await w.op.get(`/api/machines/${m}/pareto?from=2026-11-09&to=2026-11-09`)).body;
    expect(p.map((x: any) => [x.reason, x.minutes, x.cumulative])).toEqual([['故障', 60, 0.5], ['段取り替え', 60, 1]]);
    expect((await w.op.get(`/api/machines/${m}/pareto?from=2026-11-10&to=2026-11-09`)).status).toBe(422);
    await w.prod(m, 700, 665);
    expect((await w.op.get('/api/oee.csv?date=2026-11-09')).body).toContain('M1,A,480,120,700,665');
  });
});
