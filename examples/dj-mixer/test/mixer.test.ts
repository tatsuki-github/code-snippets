import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('曲の登録', () => {
  it('キーは Camelot に正規化(Am → 8A、F#m → 11A、Db → 3B)。キーを解釈できない・BPM が範囲外は 422、同じアーティストの同じ曲は 409', async () => {
    const w = await world();
    const r = await w.a.post('/api/tracks', { title: 'Midnight', artist: 'DJ X', bpm: 128, key: 'Am', energy: 6 });
    expect(r.status).toBe(201); expect(r.body.key).toBe('8A');
    expect((await w.a.post('/api/tracks', { title: 'Sunrise', artist: 'DJ X', bpm: 124, key: 'F♯ minor' })).body.key).toBe('11A');
    expect((await w.a.post('/api/tracks', { title: 'Midnight', artist: 'DJ X', bpm: 128, key: 'Am' })).status).toBe(409);
    expect((await w.a.post('/api/tracks', { title: 'x', artist: 'y', bpm: 128, key: 'H' })).status).toBe(422);
    expect((await w.a.post('/api/tracks', { title: 'x', artist: 'y', bpm: 20, key: 'Am' })).status).toBe(422);
    expect((await w.a.post('/api/tracks', { title: 'x', artist: 'y', bpm: 128, key: 'Am', energy: 11 })).status).toBe(422);
  });
  it('CSV の取り込み: 正しい行だけ登録し、重複・不正な行は行番号つきで返す(ヘッダーが 1 行目)', async () => {
    const w = await world(); await w.add('Existing', 120, 'C', 5, 'A');
    const csv = ['title,artist,bpm,key,energy,duration', 'Good,A,128,Am,6,240', 'Existing,A,120,C,5,200', 'BadKey,A,128,Zz,6,200', 'FastOne,A,300,Am,6,200', 'NoEnergy,A,126,"E minor",,180', ',A,120,C,5,100', 'BadEnergy,A,120,C,15,100'].join('\n');
    const r = await w.a.post('/api/tracks/import', { csv });
    expect(r.status).toBe(201); expect(r.body.inserted).toBe(2);
    expect(r.body.skipped).toEqual([{ line: 3, reason: '登録済みの曲です' }, { line: 4, reason: expect.stringContaining('キー') }, { line: 5, reason: expect.stringContaining('BPM') }, { line: 7, reason: expect.stringContaining('空') }, { line: 8, reason: expect.stringContaining('エナジー') }]);
    expect((await w.a.get('/api/tracks?key=Em')).body.map((t: any) => t.title)).toEqual(['NoEnergy']); // E minor = 9A
    expect((await w.a.post('/api/tracks/import', { csv: '' })).status).toBe(422);
  });
  it('一覧の絞り込み(BPM の範囲・キー)。不正な値は 422', async () => {
    const w = await world(); await w.add('Slow', 100, 'C'); await w.add('Mid', 124, 'Am'); await w.add('Fast', 140, 'Am');
    expect((await w.a.get('/api/tracks?bpmMin=120&bpmMax=130')).body.map((t: any) => t.title)).toEqual(['Mid']);
    expect((await w.a.get('/api/tracks?key=8A')).body.map((t: any) => t.title)).toEqual(['Mid', 'Fast']);
    expect((await w.a.get('/api/tracks?bpmMin=abc')).status).toBe(422); expect((await w.a.get('/api/tracks?key=nope')).status).toBe(422);
  });
});

describe('選曲', () => {
  it('次にかける曲: 相性の高い順(平行調 > 同じキーで少し違うテンポ > 隣のキー > +2 > 斜め)。テンポが合わせられない曲と自分自身は出ない', async () => {
    const w = await world();
    const cur = await w.add('Current', 128, 'Am', 6);
    await w.add('Relative', 128, 'C', 6); await w.add('SameKey', 130, 'Am', 6); await w.add('Adjacent', 126, 'Em', 7); await w.add('Boost', 128, 'Bm', 6); await w.add('Diagonal', 128, 'G', 6);
    await w.add('TooFast', 140, 'Dm', 6); await w.add('Unrelated', 128, 'Dbm', 6);
    const r = (await w.a.get(`/api/tracks/${cur}/next`)).body;
    expect(r.map((t: any) => t.title)).toEqual(['Relative', 'SameKey', 'Adjacent', 'Boost', 'Diagonal']);
    expect(r[0]).toMatchObject({ score: 0.94, keyRelation: 'relative', pitchPct: 0 });
    expect((await w.a.get(`/api/tracks/${cur}/next?limit=2`)).body).toHaveLength(2);
    expect((await w.a.get(`/api/tracks/${cur}/next?maxPitchPct=12`)).body.map((t: any) => t.title)).toContain('TooFast');
    expect((await w.a.get('/api/tracks/999/next')).status).toBe(404);
  });
  it('セットの並べ替え: 開始の曲から順に。つなぎが弱い(相性 0.5 未満)ところは weak', async () => {
    const w = await world();
    const a = await w.add('A', 128, 'Am'); const c = await w.add('C', 130, 'F#m'); const b = await w.add('B', 126, 'Em'); const far = await w.add('Far', 128, 'Cm'); // 5A: どの曲ともキーがぶつかる
    const r = (await w.a.post('/api/sets/plan', { trackIds: [a, c, b, far], startId: a })).body;
    expect(r.order.map((t: any) => t.title)).toEqual(['A', 'B', 'C', 'Far']);
    expect(r.transitions.map((t: any) => [t.from, t.to, t.weak])).toEqual([[a, b, false], [b, c, false], [c, far, true]]);
    expect((await w.a.post('/api/sets/plan', { trackIds: [a, a] })).status).toBe(422); expect((await w.a.post('/api/sets/plan', { trackIds: [a, b], startId: far })).status).toBe(422);
    expect((await w.a.post('/api/sets/plan', { trackIds: [a, 999] })).status).toBe(404);
  });
  it('セットの保存と取得: 本人か管理者だけが見られる', async () => {
    const w = await world(); const a = await w.add('A', 128, 'Am'); const b = await w.add('B', 126, 'Em');
    const id = (await w.a.post('/api/sets', { name: '金曜の夜', trackIds: [b, a] })).body.id;
    expect((await w.a.get(`/api/sets/${id}`)).body).toMatchObject({ name: '金曜の夜', tracks: [{ title: 'B' }, { title: 'A' }] });
    expect((await w.b.get(`/api/sets/${id}`)).status).toBe(403); expect((await w.admin.get(`/api/sets/${id}`)).status).toBe(200);
    expect((await w.a.get('/api/sets/999')).status).toBe(404); expect((await w.a.post('/api/sets', { name: 'x', trackIds: [999] })).status).toBe(404);
  });
});
