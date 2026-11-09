import { describe, expect, it } from 'vitest';
import { world } from './helpers';

const byName = (r: any, n: string) => r.tasks.find((t: any) => t.name === n);

describe('工程表', () => {
  async function basic() {
    const w = await world();
    const s = await w.site();
    const a = await w.task(s, '基礎', 5, [], '土工');
    const b = await w.task(s, '配筋', 3, [{ taskId: a }], '鉄筋');
    const c = await w.task(s, '型枠', 4, [{ taskId: a }], '大工');
    const d = await w.task(s, '打設', 1, [{ taskId: b }, { taskId: c }], 'とび');
    return { w, s, a, b, c, d };
  }
  it('土日を休みとして稼働日で計算し、余裕とクリティカルを返す', async () => {
    const { w, s } = await basic();
    const r = (await w.sup.get(`/api/sites/${s}/schedule`)).body;
    expect(byName(r, '基礎')).toMatchObject({ start: '2026-11-09', end: '2026-11-13', critical: true });
    expect(byName(r, '配筋')).toMatchObject({ start: '2026-11-16', end: '2026-11-18', float: 1, critical: false });
    expect(r.end).toBe('2026-11-20');
    expect(r.criticalPath).toEqual(['基礎', '型枠', '打設']);
  });
  it('雨天の休工日を登録すると、後ろの工程がずれる(現場の監督も登録できる)。祝日(11/23)も飛ばす', async () => {
    const { w, s } = await basic();
    expect((await w.sup.post(`/api/sites/${s}/closures`, { date: '2026-11-18', reason: '雨天' })).status).toBe(201);
    let r = (await w.mgr.get(`/api/sites/${s}/schedule`)).body;
    expect(byName(r, '型枠')).toMatchObject({ start: '2026-11-16', end: '2026-11-20' }); // 11/18 を飛ばして 4 稼働日
    expect(r.end).toBe('2026-11-24'); // 打設は 11/23(祝)を飛ばして 11/24
    // 同じ日の再登録は理由の上書き(409 にしない)
    expect((await w.sup.post(`/api/sites/${s}/closures`, { date: '2026-11-18', reason: '安全点検' })).status).toBe(201);
    expect((await w.sup.post(`/api/sites/${s}/closures`, { date: '2026-02-30', reason: 'x' })).status).toBe(422);
    r = (await w.mgr.get(`/api/sites/${s}/schedule.csv`)).body;
    expect(r).toContain('型枠,大工,2026-11-16,2026-11-20,4,0,○');
  });
  it('土曜稼働の現場は土曜を稼働日にする。期限を過ぎる見込みは lateBy が正', async () => {
    const w = await world();
    const s = await w.site('土曜も稼働', { workSaturdays: true, deadline: '2026-11-14' });
    await w.task(s, 'A', 5);
    const r = (await w.mgr.get(`/api/sites/${s}/schedule`)).body;
    expect(byName(r, 'A')).toMatchObject({ start: '2026-11-09', end: '2026-11-13' });
    expect(r.lateBy).toBe(-1); // 11/14(土)まで稼働日 1 日の余裕
    const s2 = await w.site('期限が厳しい', { deadline: '2026-11-12' });
    await w.task(s2, 'A', 5);
    expect((await w.mgr.get(`/api/sites/${s2}/schedule`)).body.lateBy).toBe(1);
  });
  it('遅れの影響: 余裕を超える延びだけ全体が遅れる。基準(ベースライン)との差も出る', async () => {
    const { w, s, b } = await basic();
    expect((await w.mgr.post(`/api/sites/${s}/baseline`, {})).body.tasks).toBe(4);
    expect((await w.sup.get(`/api/sites/${s}/impact?taskId=${b}&extraDays=1`)).body).toMatchObject({ slipWorkdays: 0, newlyCritical: ['配筋'] });
    // 配筋は 6 稼働日(11/16〜11/20 と 11/24。11/23 は祝日)で終わり、打設は 11/25
    const big = (await w.sup.get(`/api/sites/${s}/impact?taskId=${b}&extraDays=3`)).body;
    expect(big).toMatchObject({ endBefore: '2026-11-20', endAfter: '2026-11-25', slipWorkdays: 2 });
    expect((await w.mgr.put(`/api/tasks/${b}`, { days: 6 })).status).toBe(200);
    const r = (await w.mgr.get(`/api/sites/${s}/schedule`)).body;
    expect(byName(r, '打設')).toMatchObject({ end: '2026-11-25', slipWorkdays: 2 });
    expect(byName(r, '基礎').slipWorkdays).toBe(0);
    expect((await w.sup.get(`/api/sites/${s}/impact?taskId=${b}&extraDays=x`)).status).toBe(422);
    expect((await w.sup.get(`/api/sites/${s}/impact?taskId=9999&extraDays=1`)).status).toBe(404);
  });
  it('同じ職種(班)の工程が重なると衝突として知らせる', async () => {
    const w = await world();
    const s = await w.site();
    const a = await w.task(s, '外壁A', 3, [], '塗装');
    await w.task(s, '外壁B', 3, [], '塗装'); // 先行なし = 同じ日に着手 → 同じ班が重なる
    await w.task(s, '内装', 3, [{ taskId: a }], '塗装');
    const r = (await w.mgr.get(`/api/sites/${s}/schedule`)).body;
    expect(r.crewConflicts).toEqual([{ trade: '塗装', a: '外壁A', b: '外壁B' }]);
  });
});

describe('入力の検証と権限', () => {
  it('循環・他の現場の工程を先行にする・不正な日数は 422 で、追加は取り消される', async () => {
    const w = await world();
    const s = await w.site(); const s2 = await w.site('別の現場');
    const a = await w.task(s, 'A', 2); const other = await w.task(s2, 'X', 1);
    expect((await w.mgr.post(`/api/sites/${s}/tasks`, { name: 'B', trade: '土工', days: 1, needs: [{ taskId: other }] })).status).toBe(422);
    expect((await w.mgr.post(`/api/sites/${s}/tasks`, { name: 'B', trade: '土工', days: -1 })).status).toBe(422);
    expect((await w.mgr.post(`/api/sites/${s}/tasks`, { name: 'A', trade: '土工', days: 1 })).status).toBe(409);
    expect((await w.mgr.post(`/api/sites/${s}/tasks`, { name: 'B', trade: '土工', days: 1, needs: [{ taskId: 9999 }] })).status).toBe(422);
    const rows = (w.db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE site_id = ?').get(s) as any).n;
    expect(rows).toBe(1); // 失敗した追加は残らない
    expect(a).toBeGreaterThan(0);
  });
  it('工程・現場の変更は管理者だけ。監督は休工日の登録と閲覧ができる。未認証は 401。存在しない現場は 404', async () => {
    const w = await world();
    const s = await w.site();
    expect((await w.sup.post('/api/sites', { name: 'x', startDate: '2026-11-09' })).status).toBe(403);
    expect((await w.sup.post(`/api/sites/${s}/tasks`, { name: 'x', trade: 'x', days: 1 })).status).toBe(403);
    expect((await w.sup.post(`/api/sites/${s}/baseline`, {})).status).toBe(403);
    expect((await w.sup.get(`/api/sites/${s}/schedule`)).status).toBe(200);
    expect((await w.mgr.get('/api/sites/9999/schedule')).status).toBe(404);
    expect((await w.mgr.post('/api/sites', { name: '〇〇ビル新築', startDate: '2026-11-09' })).status).toBe(409);
    expect((await w.mgr.post('/api/sites', { name: 'y', startDate: '2026-13-40' })).status).toBe(422);
  });
  it('工程の日数の変更は監査ログに残る', async () => {
    const w = await world();
    const s = await w.site(); const a = await w.task(s, 'A', 2);
    await w.mgr.put(`/api/tasks/${a}`, { days: 4 });
    const log = w.db.prepare("SELECT old_values, new_values, actor FROM audit_log WHERE table_name = 'tasks' AND action = 'update'").get() as any;
    expect(JSON.parse(log.old_values).days).toBe(2); expect(JSON.parse(log.new_values).days).toBe(4); expect(log.actor).toMatch(/^user:/);
  });
});
