import { baseWorld } from './base';
export { PW, jst } from './base';
const H = (c: string) => c.repeat(64);
export const hash = (n: number) => H(n.toString(16));
/**
 * 社内(全社員が閲覧)/ 経理(継承を切り、経理部だけが編集)/ 営業(営業部が編集)。
 * 利用者: admin・fin(経理部)・sales(営業部)・staff(どこにも属さない)
 */
export async function world(start = '2026-11-09T10:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['fin@x.example.com', 'member'], ['sales@x.example.com', 'member'], ['staff@x.example.com', 'member']]);
  const c = { admin: w.clients['admin@x.example.com']!, fin: w.clients['fin@x.example.com']!, sales: w.clients['sales@x.example.com']!, staff: w.clients['staff@x.example.com']! };
  const uid = (n: string) => (w.db.prepare('SELECT id FROM users WHERE email = ?').get(`${n}@x.example.com`) as { id: number }).id;
  await c.admin.post('/api/groups', { name: 'finance', userIds: [uid('fin')] }); await c.admin.post('/api/groups', { name: 'sales', userIds: [uid('sales')] });
  const node = async (client: typeof c.admin, body: object) => { const r = await client.post('/api/nodes', body); if (r.status !== 201) throw new Error(`node: ${r.status} ${JSON.stringify(r.body)}`); return r.body.id as number; };
  const root = await node(c.admin, { kind: 'folder', name: '社内' });
  await c.admin.put(`/api/nodes/${root}/acl`, { entries: [{ principal: 'group:all', allow: 'view' }] });
  const keiri = await node(c.admin, { parentId: root, kind: 'folder', name: '経理' });
  await c.admin.put(`/api/nodes/${keiri}/inherit`, { inherit: false }); await c.admin.put(`/api/nodes/${keiri}/acl`, { entries: [{ principal: 'group:finance', allow: 'edit' }] });
  const eigyo = await node(c.admin, { parentId: root, kind: 'folder', name: '営業' });
  await c.admin.put(`/api/nodes/${eigyo}/acl`, { entries: [{ principal: 'group:sales', allow: 'edit' }] });
  return { ...w, c, uid, node, root, keiri, eigyo };
}
