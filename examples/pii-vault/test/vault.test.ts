import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('保管と閲覧', () => {
  it('既定は伏せ字。元の値は個人情報管理者だけが目的つきで見られ、閲覧は記録される。DB には平文が無い', async () => {
    const w = await world();
    const id = await w.customer();
    expect((await w.staff.get(`/api/customers/${id}`)).body).toMatchObject({ name: '山***', email: 'y***@example.com', phone: '***-****-5678', status: 'active', anonymized: false });
    expect((await w.staff.get(`/api/customers/${id}?reveal=1&purpose=問い合わせ対応`)).status).toBe(403);
    expect((await w.dpo.get(`/api/customers/${id}?reveal=1`)).status).toBe(422); // 目的なし
    expect((await w.dpo.get(`/api/customers/${id}?reveal=1&purpose=ab`)).status).toBe(422);
    expect((await w.dpo.get(`/api/customers/${id}?reveal=1&purpose=問い合わせ対応`)).body).toMatchObject({ name: '山田太郎', email: 'yamada@example.com', phone: '090-1234-5678' });
    expect((await w.dpo.get(`/api/customers/${id}/access-log`)).body).toEqual([expect.objectContaining({ purpose: '問い合わせ対応', fields: 'name,email,phone' })]);
    expect((await w.staff.get(`/api/customers/${id}/access-log`)).status).toBe(403);
    const row = JSON.stringify(w.db.prepare('SELECT * FROM customers WHERE id = ?').get(id));
    for (const plain of ['山田', 'yamada', '1234', '090']) expect(row).not.toContain(plain);
    expect(() => w.db.prepare('UPDATE access_log SET purpose = ?').run('改ざんの目的')).toThrow(/append-only/);
    expect(() => w.db.prepare('DELETE FROM access_log').run()).toThrow(/append-only/);
  });
  it('メールの大文字小文字・空白の違いは同じ顧客として 409。不正なメールは 422', async () => {
    const w = await world();
    await w.customer();
    expect((await w.staff.post('/api/customers', { name: 'x', email: ' YAMADA@example.com', phone: '1' })).status).toBe(409);
    expect((await w.staff.post('/api/customers', { name: 'x', email: 'not-an-email', phone: '1' })).status).toBe(422);
    expect((await w.staff.get('/api/customers/999')).status).toBe(404);
  });
  it('問い合わせの本文: スタッフには電話・メールを伏せて見せ、個人情報管理者が目的つきで見ると原文', async () => {
    const w = await world();
    const id = await w.customer();
    const t = (await w.staff.post(`/api/customers/${id}/tickets`, { body: '折り返しは 090-1234-5678 まで。メール yamada@example.com' })).body.id;
    const masked = (await w.staff.get(`/api/tickets/${t}`)).body.body as string;
    expect(masked).toBe('折り返しは [PHONE_1] まで。メール [EMAIL_1]');
    expect((await w.staff.get(`/api/tickets/${t}?reveal=1&purpose=不正利用の調査`)).status).toBe(403);
    expect((await w.dpo.get(`/api/tickets/${t}?reveal=1&purpose=不正利用の調査`)).body.body).toContain('090-1234-5678');
  });
});

describe('削除請求', () => {
  it('解約していない顧客は拒否(rejected)。処理できるのは個人情報管理者だけ。法的な保全中も拒否', async () => {
    const w = await world();
    const id = await w.customer();
    const r = (await w.staff.post('/api/requests', { customerId: id, type: 'erasure' })).body;
    expect((await w.staff.post(`/api/requests/${r.id}/process`, {})).status).toBe(403);
    expect((await w.dpo.post(`/api/requests/${r.id}/process`, {})).body).toMatchObject({ status: 'rejected', reason: expect.stringContaining('解約') });
    expect((await w.dpo.post(`/api/requests/${r.id}/process`, {})).status).toBe(409);
    const id2 = await w.customer('b@example.com'); await w.staff.post(`/api/customers/${id2}/close`, {});
    expect((await w.staff.put(`/api/customers/${id2}/legal-hold`, { hold: true })).status).toBe(403);
    await w.dpo.put(`/api/customers/${id2}/legal-hold`, { hold: true });
    const r2 = (await w.staff.post('/api/requests', { customerId: id2, type: 'erasure' })).body;
    expect((await w.dpo.post(`/api/requests/${r2.id}/process`, {})).body).toMatchObject({ status: 'rejected', reason: expect.stringContaining('保全') });
  });
  it('解約済みの顧客: 会員情報と問い合わせは匿名化、取引は法定の 7 年を過ぎたものは削除・期限内のものは制限して残す。同じメールで再登録できる', async () => {
    const w = await world();
    const id = await w.customer();
    await w.tx(id, '2019-06-01'); await w.tx(id, '2025-01-01', 2000);
    const t = (await w.staff.post(`/api/customers/${id}/tickets`, { body: '電話 090-1234-5678' })).body.id; await w.staff.post(`/api/tickets/${t}/close`, {});
    await w.staff.post(`/api/customers/${id}/close`, {});
    const r = (await w.staff.post('/api/requests', { customerId: id, type: 'erasure' })).body;
    expect((await w.dpo.post(`/api/requests/${r.id}/process`, {})).body).toMatchObject({ status: 'completed', profile: 'anonymized', tickets: { anonymized: 1 }, transactions: { deleted: 1, restricted: 1 } });
    expect((await w.staff.get(`/api/customers/${id}`)).body).toMatchObject({ anonymized: true, name: null, email: null, phone: null });
    expect((await w.staff.get(`/api/tickets/${t}`)).body).toMatchObject({ anonymized: true, body: null });
    expect(w.db.prepare('SELECT amount, restricted FROM transactions').all()).toEqual([{ amount: 2000, restricted: 1 }]);
    expect((w.db.prepare('SELECT name_enc, email_enc, phone_enc, email_idx FROM customers WHERE id = ?').get(id) as any)).toEqual({ name_enc: null, email_enc: null, phone_enc: null, email_idx: null });
    expect((await w.staff.post('/api/customers', { name: '山田太郎', email: 'yamada@example.com', phone: '090-1234-5678' })).status).toBe(201); // 索引値も消えたので再登録できる
    expect((await w.staff.post(`/api/customers/${id}/tickets`, { body: 'x' })).status).toBe(409); // 匿名化済みへの追加は不可
    expect((w.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE table_name = 'transactions' AND action = 'delete'").get() as any).n).toBe(1);
  });
});

describe('開示請求と期限', () => {
  it('開示: 個人情報管理者が処理し、元の個人データを書き出す(閲覧を記録)。匿名化済みなら書き出す個人データなし', async () => {
    const w = await world();
    const id = await w.customer(); await w.tx(id, '2026-01-01', 500);
    const t = (await w.staff.post(`/api/customers/${id}/tickets`, { body: '依頼' })).body.id;
    const r = (await w.staff.post('/api/requests', { customerId: id, type: 'access' })).body;
    const done = (await w.dpo.post(`/api/requests/${r.id}/process`, {})).body;
    expect(done.status).toBe('completed');
    expect(done.data).toMatchObject({ name: '山田太郎', email: 'yamada@example.com', phone: '090-1234-5678', tickets: [{ id: t, body: '依頼' }], transactions: [{ amount: 500, createdAt: '2026-01-01' }] });
    expect((await w.dpo.get(`/api/customers/${id}/access-log`)).body[0]).toMatchObject({ purpose: `開示請求 #${r.id}` });
    await w.staff.post(`/api/customers/${id}/close`, {});
    const e = (await w.staff.post('/api/requests', { customerId: id, type: 'erasure' })).body; await w.dpo.post(`/api/requests/${e.id}/process`, {});
    const r2 = (await w.staff.post('/api/requests', { customerId: id, type: 'access' })).body;
    expect((await w.dpo.post(`/api/requests/${r2.id}/process`, {})).body).toMatchObject({ status: 'completed', data: null });
  });
  it('対応期限は受付から 30 日。7 日前から due_soon、過ぎたら overdue。処理済みは一覧に出ない', async () => {
    const w = await world();
    const id = await w.customer();
    const r = (await w.staff.post('/api/requests', { customerId: id, type: 'access' })).body;
    expect(r.deadline).toBe('2026-12-09');
    expect((await w.staff.get('/api/requests')).body[0]).toMatchObject({ state: 'open', daysLeft: 30 });
    w.clock.set('2026-12-03T09:00:00');
    expect((await w.staff.get('/api/requests?state=due_soon')).body).toHaveLength(1);
    expect((await w.staff.get('/api/requests?state=overdue')).body).toHaveLength(0);
    w.clock.set('2026-12-10T09:00:00');
    expect((await w.staff.get('/api/requests?state=overdue')).body[0]).toMatchObject({ daysLeft: -1 });
    expect((await w.staff.get('/api/requests?state=bad')).status).toBe(422);
    await w.dpo.post(`/api/requests/${r.id}/process`, {});
    expect((await w.staff.get('/api/requests')).body).toEqual([]);
  });
});

describe('保存期限のバッチ', () => {
  it('期限を過ぎた会員情報・問い合わせを匿名化、取引を削除。保全中・解約前・期限内は対象外。何度流しても同じ', async () => {
    const w = await world('2026-09-01T09:00:00');
    const a = await w.customer('a@example.com'); await w.tx(a, '2019-06-01'); await w.tx(a, '2025-01-01', 2000); await w.staff.post(`/api/customers/${a}/close`, {}); // 解約 9/1 → 10/1 に期限
    const c = await w.customer('c@example.com'); await w.tx(c, '2019-06-01'); await w.staff.post(`/api/customers/${c}/close`, {}); await w.dpo.put(`/api/customers/${c}/legal-hold`, { hold: true });
    w.clock.set('2023-01-05T09:00:00');
    const d = await w.customer('d@example.com'); const t = (await w.staff.post(`/api/customers/${d}/tickets`, { body: '古い問い合わせ' })).body.id; await w.staff.post(`/api/tickets/${t}/close`, {}); // 3 年後の 2026-01-05 に期限
    w.clock.set('2026-11-01T09:00:00');
    const b = await w.customer('b@example.com'); await w.staff.post(`/api/customers/${b}/close`, {}); // 解約 11/1 → 12/1 に期限(まだ)
    w.clock.set('2026-11-09T09:00:00');
    expect((await w.staff.post('/api/jobs/purge', {})).status).toBe(403);
    expect((await w.dpo.post('/api/jobs/purge', {})).body).toEqual({ anonymizedCustomers: 1, anonymizedTickets: 1, deletedTransactions: 1 });
    expect((await w.dpo.post('/api/jobs/purge', {})).body).toEqual({ anonymizedCustomers: 0, anonymizedTickets: 0, deletedTransactions: 0 });
    const state = (id: number) => (w.db.prepare('SELECT anonymized_at FROM customers WHERE id = ?').get(id) as any).anonymized_at;
    expect([state(a), state(b), state(c), state(d)].map((x) => x !== null)).toEqual([true, false, false, false]);
    expect(w.db.prepare('SELECT customer_id AS c, created_at AS d FROM transactions ORDER BY id').all()).toEqual([{ c: a, d: '2025-01-01' }, { c, d: '2019-06-01' }]); // 保全中の取引は残る
    w.clock.set('2026-12-02T09:00:00');
    expect((await w.dpo.post('/api/jobs/purge', {})).body.anonymizedCustomers).toBe(1); // b が期限(12/1)を過ぎた
    expect((w.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE table_name = 'customers'").get() as any).n).toBeGreaterThan(3);
  });
});
