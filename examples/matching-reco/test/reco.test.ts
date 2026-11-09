import { describe, expect, it } from 'vitest';
import { PREFS, world } from './helpers';

describe('おすすめ', () => {
  it('双方の希望に合う順(C2 1 > C6 0.8461 > C4 0.6667 > C3 0.5714)。必須(非喫煙)を満たさない C5 は出ない。公開してよい属性だけ返す', async () => {
    const w = await world(); await w.seed();
    const r = (await w.cl.me!.get('/api/recommendations')).body;
    expect(r.map((x: any) => [x.displayName, x.score])).toEqual([['C2', 1], ['C6', 0.8461], ['C4', 0.6667], ['C3', 0.5714]]);
    expect(r[1]).toMatchObject({ matched: ['area', 'smoker'], missed: ['age', 'interests'] });
    expect(r[0].profile).toEqual({ age: 31, area: '東京', interests: ['music', 'travel', 'art'] }); // smoker は公開項目ではない
    expect(JSON.stringify(r)).not.toContain('secret@example.com');
    expect((await w.cl.me!.get('/api/recommendations?limit=2')).body).toHaveLength(2);
  });
  it('相手の希望も効く: 相手が必須条件で自分を外せば出ない。相手の希望に合わないほど下がる。非公開の人・自分自身は出ない', async () => {
    const w = await world(); await w.seed();
    await w.profile('c2', { age: 31, area: '東京', interests: ['music', 'travel', 'art'], smoker: false }, [{ field: 'area', op: 'eq', value: '大阪', required: true }]);
    await w.profile('c4', { age: 29, area: '大阪', smoker: false }, [{ field: 'age', op: 'range', min: 40, max: 50, tolerance: 20, weight: 1 }]);
    await w.profile('c6', { age: 36, area: '東京', interests: ['music'], smoker: false }, [], { visible: false });
    const r = (await w.cl.me!.get('/api/recommendations')).body;
    expect(r.map((x: any) => x.displayName)).toEqual(['C3', 'C4']); // C2 は相手の必須条件で外れ、C6 は非公開
    expect(r.find((x: any) => x.displayName === 'C4').score).toBeLessThan(0.6667); // 29 歳は相手の希望(40〜50)の外で 0.45
    // 逆向き: C3 には希望条件がないので、C3 の候補には ME が出る(ME の希望に C3 が合う度合いは 0.4)
    expect((await w.cl.c3!.get('/api/recommendations')).body.find((x: any) => x.displayName === 'ME').score).toBe(0.5714);
  });
  it('地域が偏らない: 1 地域は 3 人まで、4 人目以降は demoted で後ろへ', async () => {
    const w = await world(); await w.seed();
    for (const n of ['c3', 'c4', 'c5']) await w.profile(n, { age: 30, area: '東京', interests: ['music', 'travel'], smoker: false });
    const r = (await w.cl.me!.get('/api/recommendations')).body;
    expect(r.filter((x: any) => !x.demoted && x.profile.area === '東京')).toHaveLength(3); expect(r.filter((x: any) => x.demoted).length).toBe(2);
    expect(r.slice(-2).every((x: any) => x.demoted)).toBe(true);
  });
  it('プロフィール未登録は 409。希望条件の誤り(range の min が max より大きい・near の許容幅 0)は 422', async () => {
    const w = await world();
    expect((await w.cl.me!.get('/api/recommendations')).status).toBe(409);
    expect((await w.profile('me', {}, [{ field: 'age', op: 'range', min: 40, max: 30 }])).status).toBe(422);
    expect((await w.profile('me', {}, [{ field: 'age', op: 'near', value: 30, tolerance: 0 }])).status).toBe(422);
    expect((await w.profile('me', { age: 29 }, PREFS)).status).toBe(200);
  });
  it('最近活動している人が少し上(同点なら新しいほう)', async () => {
    const w = await world(); await w.profile('me', { age: 29, area: '東京' }, []);
    await w.profile('c2', { age: 30, area: '東京' }); w.clock.set('2026-11-30T12:00:00'); await w.profile('c3', { age: 30, area: '東京' });
    const r = (await w.cl.me!.get('/api/recommendations')).body; // me の活動は 11/30 の呼び出しで更新される
    expect(r.map((x: any) => x.displayName)).toEqual(['C3', 'C2']); expect(r[0].score).toBeGreaterThan(r[1].score);
  });
});

describe('いいね・マッチ・ブロック', () => {
  it('お互いにいいねするとマッチ。二重のいいねは 409。いいね済みの相手は候補から消える。自分・存在しない相手は 404', async () => {
    const w = await world(); await w.seed();
    expect((await w.cl.me!.post('/api/likes', { toUserId: w.id.c2 })).body).toEqual({ matched: false });
    expect((await w.cl.me!.post('/api/likes', { toUserId: w.id.c2 })).status).toBe(409);
    expect((await w.cl.me!.get('/api/recommendations')).body.some((x: any) => x.displayName === 'C2')).toBe(false);
    expect((await w.cl.c2!.post('/api/likes', { toUserId: w.id.me })).body).toEqual({ matched: true });
    expect((await w.cl.me!.get('/api/matches')).body.map((m: any) => m.displayName)).toEqual(['C2']); expect((await w.cl.c2!.get('/api/matches')).body.map((m: any) => m.displayName)).toEqual(['ME']);
    expect((await w.cl.me!.post('/api/likes', { toUserId: w.id.me })).status).toBe(404); expect((await w.cl.me!.post('/api/likes', { toUserId: 9999 })).status).toBe(404);
  });
  it('1 日 20 件まで。翌日は再び可能', async () => {
    const w = await world(); await w.seed();
    const { DAILY_LIKE_LIMIT } = await import('../src/service');
    const others = Array.from({ length: DAILY_LIKE_LIMIT + 1 }, (_, i) => 1000 + i);
    for (const u of others) w.db.prepare("INSERT INTO profiles (user_id, display_name, attrs_json, prefs_json, last_active_at) VALUES (?, 'x', '{}', '[]', 0)").run(u);
    for (const u of others.slice(0, DAILY_LIKE_LIMIT)) expect((await w.cl.me!.post('/api/likes', { toUserId: u })).status).toBe(201);
    expect((await w.cl.me!.post('/api/likes', { toUserId: others[DAILY_LIKE_LIMIT] })).status).toBe(409);
    w.clock.set('2026-11-10T12:00:00'); expect((await w.cl.me!.post('/api/likes', { toUserId: others[DAILY_LIKE_LIMIT] })).status).toBe(201);
  });
  it('パス: 30 日間は候補に出ない。ブロック: 双方の候補から消え、いいね・マッチも解消。ブロックされた相手のいいねは 404(存在を知らせない)', async () => {
    const w = await world(); await w.seed();
    await w.cl.me!.post('/api/passes', { toUserId: w.id.c4 });
    expect((await w.cl.me!.get('/api/recommendations')).body.some((x: any) => x.displayName === 'C4')).toBe(false);
    w.clock.set('2026-12-09T12:00:00'); expect((await w.cl.me!.get('/api/recommendations')).body.some((x: any) => x.displayName === 'C4')).toBe(true); // 30 日後
    await w.cl.me!.post('/api/likes', { toUserId: w.id.c2 }); await w.cl.c2!.post('/api/likes', { toUserId: w.id.me });
    expect((await w.cl.me!.post('/api/blocks', { userId: w.id.c2 })).status).toBe(201);
    expect((await w.cl.me!.get('/api/matches')).body).toEqual([]);
    expect((await w.cl.c2!.post('/api/likes', { toUserId: w.id.me })).status).toBe(404);
    expect((await w.cl.me!.get('/api/recommendations')).body.some((x: any) => x.displayName === 'C2')).toBe(false);
    expect((await w.cl.c2!.get('/api/recommendations')).body.some((x: any) => x.displayName === 'ME')).toBe(false);
    expect((await w.cl.me!.post('/api/blocks', { userId: w.id.me })).status).toBe(422);
  });
});
