import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('取り込み', () => {
  it('遅れの許容(30 秒)の範囲で順序が前後しても正しい窓に入り、ウォーターマークを過ぎた窓が確定する', async () => {
    const w = await world();
    const r = await w.send('b1', [w.ev('a', '00:50', 5), w.ev('b', '00:10', 7), w.ev('c', '01:35')]);
    expect(r.body).toMatchObject({ accepted: 3, closedWindows: 1, late: 0, duplicates: 0, watermark: '2026-11-09T10:01:05.000Z' });
    const m = (await w.op.get('/api/ingest/k8s-prod/metrics')).body;
    expect(m).toEqual([{ key: 'error', windowStart: '2026-11-09T10:00:00.000Z', windowEnd: '2026-11-09T10:01:00.000Z', count: 2, sum: 12, min: 5, max: 7, revision: 1 }]);
    expect((await w.op.get('/api/ingest/k8s-prod/status')).body).toMatchObject({ openWindows: 1, pendingLate: 0 });
  });
  it('同じ batchId の再送は二重に取り込まず、前回の結果を返す。別の取り込み元は別の状態', async () => {
    const w = await world();
    const events = [w.ev('a', '00:10'), w.ev('z', '01:40')];
    const first = await w.send('b1', events);
    const again = await w.send('b1', events);
    expect(first.body.replayed).toBe(false);
    expect(again.body).toEqual({ ...first.body, replayed: true });
    expect((await w.op.get('/api/ingest/k8s-prod/metrics')).body[0].count).toBe(1);
    expect((await w.send('b1', events, 'k8s-stg')).body.replayed).toBe(false);
  });
  it('バッチをまたいでも(状態を保存して引き継ぐ)結果は 1 回で処理したのと同じ。重複する id は 1 回だけ数える', async () => {
    const w = await world();
    await w.send('b1', [w.ev('a', '00:10'), w.ev('b', '00:20'), w.ev('b', '00:20')]);
    const r2 = await w.send('b2', [w.ev('c', '00:40'), w.ev('d', '01:45')]);
    expect(r2.body).toMatchObject({ closedWindows: 1, duplicates: 0 });
    expect((await w.op.get('/api/ingest/k8s-prod/metrics')).body[0]).toMatchObject({ count: 3 });
    const w2 = await world();
    const once = await w2.send('x', [w2.ev('a', '00:10'), w2.ev('b', '00:20'), w2.ev('b', '00:20'), w2.ev('c', '00:40'), w2.ev('d', '01:45')]);
    expect(once.body.duplicates).toBe(1);
    expect((await w2.op.get('/api/ingest/k8s-prod/metrics')).body).toEqual((await w.op.get('/api/ingest/k8s-prod/metrics')).body);
  });
  it('不正な時刻のイベントは数えて除き、ほかは取り込む', async () => {
    const w = await world();
    const r = await w.send('b1', [w.ev('a', '00:10'), { id: 'bad', at: '2026-11-09 10:00:10', key: 'error', value: 1 }]);
    expect(r.body).toMatchObject({ accepted: 1, invalid: 1 });
  });
});

describe('遅れたイベントと補正', () => {
  it('遅れすぎたイベントは late として残し、再処理で確定済みの窓に足し込む(revision が上がる)。二重に足さない', async () => {
    const w = await world();
    await w.send('b1', [w.ev('a', '00:10', 1), w.ev('z', '01:50')]); // 10:00 の窓が確定
    const late = await w.send('b2', [w.ev('late1', '00:30', 10), w.ev('late1', '00:30', 10), w.ev('late2', '00:40', 20, 'warn')]);
    expect(late.body).toMatchObject({ late: 3, accepted: 0 });
    expect((await w.op.get('/api/ingest/k8s-prod/status')).body.pendingLate).toBe(2); // late1 は 1 件(主キーで重複排除)
    expect((await w.op.post('/api/ingest/k8s-prod/late/reprocess')).body).toEqual({ applied: 2 });
    expect((await w.op.post('/api/ingest/k8s-prod/late/reprocess')).body).toEqual({ applied: 0 });
    const m = (await w.op.get('/api/ingest/k8s-prod/metrics')).body;
    expect(m.find((x: any) => x.key === 'error')).toMatchObject({ count: 2, sum: 11, max: 10, revision: 2 });
    expect(m.find((x: any) => x.key === 'warn')).toMatchObject({ count: 1, sum: 20, revision: 1 }); // その窓にまだ行が無かったキーは新規
  });
  it('flush で未確定の窓を確定する。期間・キーで絞って取得できる', async () => {
    const w = await world();
    await w.send('b1', [w.ev('a', '00:10', 1, 'error'), w.ev('b', '01:10', 1, 'warn'), w.ev('c', '02:10', 1, 'error')]);
    expect((await w.op.post('/api/ingest/k8s-prod/flush')).body.closedWindows).toBe(2); // 00:00 の窓は取り込みの時点で確定済み
    expect((await w.op.get('/api/ingest/k8s-prod/metrics?key=error')).body).toHaveLength(2);
    expect((await w.op.get('/api/ingest/k8s-prod/metrics?from=2026-11-09T10:01:00Z&to=2026-11-09T10:02:00Z')).body.map((x: any) => x.key)).toEqual(['warn']);
    expect((await w.op.get('/api/ingest/k8s-prod/metrics?from=nope')).status).toBe(422);
    expect((await w.op.post('/api/ingest/bad source/flush')).status).toBe(404);
  });
});
