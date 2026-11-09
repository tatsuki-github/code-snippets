import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('取り込み', () => {
  it('CVSS からスコア・深刻度・対応期限(深刻度ごとの日数)を決める。重要度の高い資産は半分', async () => {
    const w = await world('2026-11-09T10:00:00');
    const normal = await w.asset(2); const crown = await w.asset(3);
    expect((await w.scan(normal, [{ cve: 'CVE-2026-0001', vector: w.RCE }, { cve: 'CVE-2026-0002', vector: w.XSS }])).body).toEqual({ created: 2, updated: 0, reopened: 0, autoFixed: 0 });
    await w.scan(crown, [{ cve: 'CVE-2026-0001', vector: w.RCE }]);
    const list = (await w.op.get('/api/findings')).body;
    const by = (assetId: number, cve: string) => list.find((f: any) => f.assetId === assetId && f.cve === cve);
    expect(by(normal, 'CVE-2026-0001')).toMatchObject({ score: 9.8, severity: 'critical', dueOn: '2026-11-16' });
    expect(by(normal, 'CVE-2026-0002')).toMatchObject({ score: 6.1, severity: 'medium', dueOn: '2027-02-07' });
    expect(by(crown, 'CVE-2026-0001').dueOn).toBe('2026-11-13'); // 7 日の半分(切り上げ 4 日)
  });
  it('同じ (資産, CVE) は 1 件にまとめる。再取り込みで期限は先送りにならない。同じ CVE が別の資産にあれば別', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.asset();
    await w.scan(a, [{ cve: 'CVE-2026-0001', vector: w.RCE }]);
    w.clock.set('2026-11-12T10:00:00');
    expect((await w.scan(a, [{ cve: 'CVE-2026-0001', vector: w.RCE }])).body).toMatchObject({ created: 0, updated: 1 });
    const f = (await w.op.get('/api/findings')).body;
    expect(f).toHaveLength(1);
    expect(f[0].dueOn).toBe('2026-11-16');
  });
  it('不正な行があれば全体を取り込まず、行ごとの理由を返す(重複 CVE・不正な CVE・不正なベクター)', async () => {
    const w = await world();
    const a = await w.asset();
    const r = await w.scan(a, [{ cve: 'CVE-2026-0001', vector: w.RCE }, { cve: 'CVE-2026-0001', vector: w.RCE }, { cve: 'XX-1', vector: w.RCE }, { cve: 'CVE-2026-0003', vector: 'CVSS:4.0/AV:N' }]);
    expect(r.status).toBe(422);
    expect(r.body.error.details.errors.map((e: any) => e.index)).toEqual([1, 2, 3]);
    expect((await w.op.get('/api/findings')).body).toEqual([]);
  });
  it('フルスキャンで消えたものは修正済みになり、再検出されたら再オープン(期限を取り直す)', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.asset();
    await w.scan(a, [{ cve: 'CVE-2026-0001', vector: w.RCE }, { cve: 'CVE-2026-0002', vector: w.XSS }]);
    expect((await w.scan(a, [{ cve: 'CVE-2026-0002', vector: w.XSS }], true)).body.autoFixed).toBe(1);
    expect((await w.op.get('/api/findings')).body.map((f: any) => f.cve)).toEqual(['CVE-2026-0002']);
    w.clock.set('2026-12-01T10:00:00');
    expect((await w.scan(a, [{ cve: 'CVE-2026-0001', vector: w.RCE }, { cve: 'CVE-2026-0002', vector: w.XSS }])).body).toMatchObject({ reopened: 1, updated: 1 });
    expect((await w.op.get('/api/findings')).body.find((f: any) => f.cve === 'CVE-2026-0001').dueOn).toBe('2026-12-08');
    // 部分スキャンでは消さない
    expect((await w.scan(a, [], false)).body.autoFixed).toBe(0);
  });
});

describe('対応', () => {
  it('期限超過の日数と、ダッシュボード。対応中・修正済み・誤検知の遷移', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.asset();
    await w.scan(a, [{ cve: 'CVE-2026-0001', vector: w.RCE }, { cve: 'CVE-2026-0002', vector: w.XSS }]);
    const [crit] = (await w.op.get('/api/findings')).body;
    expect((await w.op.post(`/api/findings/${crit.id}/start`)).body.status).toBe('in_progress');
    expect((await w.op.post(`/api/findings/${crit.id}/start`)).status).toBe(409);
    w.clock.set('2026-11-20T10:00:00');
    const d = (await w.op.get('/api/dashboard')).body;
    expect(d).toMatchObject({ open: 2, overdue: 1, bySeverity: { critical: { open: 1, overdue: 1 }, medium: { open: 1, overdue: 0 } } });
    expect(d.top[0]).toMatchObject({ cve: 'CVE-2026-0001', overdueDays: 4 });
    expect((await w.op.post(`/api/findings/${crit.id}/fix`)).body.status).toBe('fixed');
    expect((await w.op.post(`/api/findings/${crit.id}/dismiss`, { note: 'x' })).status).toBe(409);
    expect((await w.op.get('/api/findings.csv')).body).toContain('CVE-2026-0002,テスト,medium,6.1,open,2027-02-07,0');
  });
  it('リスクの受容は管理者だけ・期限は 1 年以内。期限が過ぎたら未対応に戻って見える', async () => {
    const w = await world('2026-11-09T10:00:00');
    const a = await w.asset();
    await w.scan(a, [{ cve: 'CVE-2026-0002', vector: w.XSS }]);
    const [f] = (await w.op.get('/api/findings')).body;
    expect((await w.op.post(`/api/findings/${f.id}/accept`, { until: '2026-12-31', reason: '改修予定なし' })).status).toBe(403);
    expect((await w.admin.post(`/api/findings/${f.id}/accept`, { until: '2028-01-01', reason: 'x' })).status).toBe(422);
    expect((await w.admin.post(`/api/findings/${f.id}/accept`, { until: '2026-11-09', reason: 'x' })).status).toBe(422);
    expect((await w.admin.post(`/api/findings/${f.id}/accept`, { until: '2026-12-31', reason: '改修予定なし' })).body.status).toBe('accepted');
    expect((await w.op.get('/api/findings')).body).toEqual([]);
    w.clock.set('2027-01-01T10:00:00');
    expect((await w.op.get('/api/findings')).body[0]).toMatchObject({ status: 'open', acceptanceExpired: '2026-12-31' });
  });
});
