import { baseWorld } from './base';
export { PW, jst } from './base';
type Client = Awaited<ReturnType<typeof baseWorld>>['op'];
export const receipt = (n: number) => `sha256:${n.toString(16).padStart(64, '0')}`;
export async function world(start = '2026-11-09T10:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['e1@x.example.com', 'employee'], ['e2@x.example.com', 'employee'], ['ap@x.example.com', 'approver'], ['ac@x.example.com', 'accounting']]);
  const c = w.clients; const admin = c['admin@x.example.com']!; const e1 = c['e1@x.example.com']!; const e2 = c['e2@x.example.com']!; const ap = c['ap@x.example.com']!; const ac = c['ac@x.example.com']!;
  const uid = (email: string) => (w.db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number }).id;
  /** 下書きの申請に明細を足す。lines: 各明細(日付の既定は 2026-11-05)。 */
  const draft = async (who: Client, lines: object[], extra: object = {}) => {
    const id = (await who.post('/api/claims', { title: '11月の出張', ...extra })).body.id as number;
    for (const l of lines) { const r = await who.post(`/api/claims/${id}/lines`, { date: '2026-11-05', description: '明細', ...l }); if (r.status !== 201) throw new Error(`line failed: ${JSON.stringify(r.body)}`); }
    return id;
  };
  const submitted = async (who: Client, lines: object[], extra: object = {}) => { const id = await draft(who, lines, extra); const r = await who.post(`/api/claims/${id}/submit`); if (r.status !== 200) throw new Error(`submit failed: ${JSON.stringify(r.body)}`); return id; };
  const register = (invoiceNo = 'T7000012050002', registeredOn = '2023-10-01') => ac.put('/api/registry', { invoiceNo, registeredOn });
  return { ...w, admin, e1, e2, ap, ac, uid, draft, submitted, register };
}
