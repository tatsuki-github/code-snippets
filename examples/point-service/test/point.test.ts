import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('付与', () => {
  it('100 円ごとに 1 ポイント。有効期限は付与から 12 か月後の月末。同じ注文番号の再送は二重に付与しない', async () => {
    const w = await world('2026-01-10T10:00:00');
    const m = await w.member();
    expect((await w.earn(m, 'ORD-1', 5990)).body).toEqual({ points: 59, duplicate: false });
    expect((await w.earn(m, 'ORD-1', 5990)).body).toEqual({ points: 59, duplicate: true });
    expect(await w.bal(m)).toBe(59);
    expect((w.db.prepare('SELECT expires_on FROM lots WHERE member_id = ?').get(m) as any).expires_on).toBe('2027-01-31');
    expect((await w.earn(m, 'ORD-2', 99)).body.points).toBe(0);
  });
});

describe('利用', () => {
  it('期限の近いロットから先に使う。足りなければ何も使わず 409。同じ reference の再送は二重に引かない', async () => {
    const w = await world('2026-01-10T10:00:00');
    const m = await w.member();
    await w.earn(m, 'A', 50000); // 500 pt、2027-01-31 まで
    w.clock.set('2026-06-01T10:00:00');
    await w.earn(m, 'B', 30000); // 300 pt、2027-06-30 まで
    const r = await w.spend(m, 'P-1', 600);
    expect(r.body.allocations.map((x: any) => x.points)).toEqual([500, 100]);
    expect(await w.bal(m)).toBe(200);
    expect((await w.spend(m, 'P-1', 600)).body).toMatchObject({ duplicate: true, points: 600 });
    expect(await w.bal(m)).toBe(200);
    const short = await w.spend(m, 'P-2', 201);
    expect(short.status).toBe(409);
    expect(short.body.error.details).toEqual({ shortfall: 1, available: 200 });
    expect(await w.bal(m)).toBe(200);
  });
});

describe('失効', () => {
  it('期限の日までは使え、翌日に失効。バッチは何度流しても同じ(冪等)。台帳に失効が残る', async () => {
    const w = await world('2026-01-10T10:00:00');
    const m = await w.member();
    await w.earn(m, 'A', 50000);
    w.clock.set('2027-01-31T23:00:00');
    expect(await w.bal(m)).toBe(500);
    expect((await w.op.post('/api/expire')).body).toEqual({ lots: 0, points: 0 });
    w.clock.set('2027-02-01T00:30:00');
    expect(await w.bal(m)).toBe(0);
    expect((await w.op.post('/api/expire')).body).toEqual({ lots: 1, points: 500 });
    expect((await w.op.post('/api/expire')).body).toEqual({ lots: 0, points: 0 });
    expect((await w.op.get(`/api/members/${m}/ledger`)).body.map((x: any) => [x.kind, x.points])).toEqual([['earn', 500], ['expire', 500]]);
    expect((await w.spend(m, 'late', 1)).status).toBe(409);
  });
  it('近く失効するポイントを失効日ごとに返す', async () => {
    const w = await world('2026-01-10T10:00:00');
    const m = await w.member();
    await w.earn(m, 'A', 50000);
    w.clock.set('2026-12-20T10:00:00');
    expect((await w.op.get(`/api/members/${m}/expiring?days=60`)).body.expiring).toEqual([{ expiresOn: '2027-01-31', points: 500 }]);
    expect((await w.op.get(`/api/members/${m}/expiring?days=30`)).body.expiring).toEqual([]);
  });
});

describe('返品の戻し', () => {
  it('元のロットが有効なら元へ戻る。1 回だけ。存在しない利用は 404', async () => {
    const w = await world('2026-01-10T10:00:00');
    const m = await w.member();
    await w.earn(m, 'A', 50000);
    await w.spend(m, 'P-1', 200);
    expect((await w.op.post(`/api/members/${m}/reverse`, { reference: 'P-1' })).body).toEqual({ restored: 200, renewed: 0 });
    expect(await w.bal(m)).toBe(500);
    expect((await w.op.post(`/api/members/${m}/reverse`, { reference: 'P-1' })).status).toBe(409);
    expect((await w.op.post(`/api/members/${m}/reverse`, { reference: 'NOPE' })).status).toBe(404);
  });
  it('元のロットが失効した後の返品は、新しい有効期限(戻した日から 12 か月後の月末)のロットで戻る', async () => {
    const w = await world('2026-01-10T10:00:00');
    const m = await w.member();
    await w.earn(m, 'A', 50000);
    await w.spend(m, 'P-1', 200);
    w.clock.set('2027-02-15T10:00:00');
    await w.op.post('/api/expire');
    expect((await w.op.post(`/api/members/${m}/reverse`, { reference: 'P-1' })).body).toEqual({ restored: 0, renewed: 200 });
    expect(await w.bal(m)).toBe(200);
    expect((w.db.prepare("SELECT expires_on FROM lots WHERE reference LIKE 'reverse:%'").get() as any).expires_on).toBe('2028-02-29');
    expect((await w.op.get(`/api/members/${m}/ledger.csv`)).body).toContain('2027-02-15,reverse,P-1,200');
  });
});
