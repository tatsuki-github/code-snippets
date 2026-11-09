import { describe, expect, it } from 'vitest';
import { hash, world } from './helpers';

describe('見える範囲', () => {
  it('全社員が閲覧できる「社内」の下でも、継承を切った「経理」は経理部以外には存在しないものとして 404。ツリーにも出ない', async () => {
    const w = await world();
    expect((await w.c.staff.get(`/api/nodes/${w.root}`)).body.children.map((x: any) => x.name)).toEqual(['営業']); // 経理は見えない
    expect((await w.c.staff.get(`/api/nodes/${w.keiri}`)).status).toBe(404);
    expect((await w.c.staff.get('/api/tree')).body.map((x: any) => x.name).sort()).toEqual(['営業', '社内']);
    expect((await w.c.fin.get('/api/tree')).body.map((x: any) => x.name).sort()).toEqual(['社内', '経理', '営業'].sort());
    expect((await w.c.fin.get(`/api/nodes/${w.keiri}`)).body).toMatchObject({ level: 'edit' });
    expect((await w.c.admin.get('/api/tree')).body).toHaveLength(3);
  });
  it('権限のある子孫への「通り道」の祖先は、名前だけ見える(traverseOnly)。中身は見えない', async () => {
    const w = await world();
    const memo = await w.node(w.c.admin, { parentId: w.keiri, kind: 'document', name: '決算メモ' });
    await w.c.admin.put(`/api/nodes/${memo}/acl`, { entries: [{ principal: `user:${w.uid('staff')}`, allow: 'view' }] });
    const t = (await w.c.staff.get('/api/tree')).body;
    expect(t.find((x: any) => x.name === '経理')).toMatchObject({ traverseOnly: true, level: 'none' }); expect(t.find((x: any) => x.name === '決算メモ')).toMatchObject({ traverseOnly: false, level: 'view' });
    expect((await w.c.staff.get(`/api/nodes/${w.keiri}`)).status).toBe(404); // 通り道は名前だけ。詳細は見られない
    expect((await w.c.staff.get(`/api/nodes/${memo}`)).body.level).toBe('view');
  });
  it('権限が見える(view)けれど足りないのは 403、見えないのは 404(存在を知らせない)', async () => {
    const w = await world();
    expect((await w.c.staff.post('/api/nodes', { parentId: w.root, kind: 'folder', name: 'x' })).status).toBe(403); // 社内は閲覧のみ
    expect((await w.c.staff.post('/api/nodes', { parentId: w.keiri, kind: 'folder', name: 'x' })).status).toBe(404);
    expect((await w.c.staff.post('/api/nodes', { kind: 'folder', name: 'root2' })).status).toBe(403); // ルートは管理者のみ
  });
});

describe('文書と版', () => {
  it('編集権限で文書を作ると書類番号(年ごとの連番)が付く。版は 1, 2, … 直前と同じ内容は 409。権限のない人は 403', async () => {
    const w = await world();
    const a = await w.c.sales.post('/api/nodes', { parentId: w.eigyo, kind: 'document', name: '提案書' }); const b = await w.c.sales.post('/api/nodes', { parentId: w.eigyo, kind: 'document', name: '見積書' });
    expect([a.body.docNo, b.body.docNo]).toEqual(['DOC-2026-00001', 'DOC-2026-00002']);
    const v = (n: number, c = w.c.sales) => c.post(`/api/documents/${a.body.id}/versions`, { sha256: hash(n), size: 100 });
    expect((await v(1)).body.version).toBe(1); expect((await v(2)).body.version).toBe(2); expect((await v(2)).status).toBe(409); expect((await v(1)).body.version).toBe(3); // 一つ前以外と同じなら新しい版
    expect((await v(5, w.c.staff)).status).toBe(403);
    expect((await w.c.sales.get(`/api/nodes/${a.body.id}`)).body).toMatchObject({ version: 3, docNo: 'DOC-2026-00001' });
    expect((await w.c.sales.post(`/api/documents/${w.eigyo}/versions`, { sha256: hash(1), size: 1 })).status).toBe(422); // フォルダに版は付けない
  });
  it('同じ場所に同じ名前は作れない(ごみ箱の中のものは別)。文書の下には作れない', async () => {
    const w = await world();
    const doc = await w.node(w.c.sales, { parentId: w.eigyo, kind: 'document', name: '提案書' });
    expect((await w.c.sales.post('/api/nodes', { parentId: w.eigyo, kind: 'document', name: '提案書' })).status).toBe(409);
    expect((await w.c.sales.post('/api/nodes', { parentId: doc, kind: 'folder', name: 'x' })).status).toBe(422);
    await w.c.admin.delete(`/api/nodes/${doc}`); expect((await w.c.sales.post('/api/nodes', { parentId: w.eigyo, kind: 'document', name: '提案書' })).status).toBe(201);
  });
});

describe('アクセス権の設定', () => {
  it('設定には manage が必要。存在しないグループ・不正な principal・重複は 422。置き換えは監査ログに残る', async () => {
    const w = await world();
    expect((await w.c.sales.put(`/api/nodes/${w.eigyo}/acl`, { entries: [] })).status).toBe(403); // edit では設定できない
    const put = (entries: object[]) => w.c.admin.put(`/api/nodes/${w.eigyo}/acl`, { entries });
    expect((await put([{ principal: 'group:nope', allow: 'view' }])).status).toBe(422); expect((await put([{ principal: 'staff', allow: 'view' }])).status).toBe(422);
    expect((await put([{ principal: 'group:sales' }])).status).toBe(422); expect((await put([{ principal: 'group:sales', allow: 'view' }, { principal: 'group:sales', allow: 'edit' }])).status).toBe(422);
    expect((await put([{ principal: 'group:sales', allow: 'manage' }])).status).toBe(200);
    const log = w.db.prepare("SELECT action FROM audit_log WHERE table_name = 'acl' AND row_id LIKE ?").all(`${w.eigyo}:%`) as any[];
    expect(log.map((l) => l.action)).toEqual(['insert', 'delete', 'insert']); // 最初の設定 → 置き換えで削除と追加
  });
  it('manage を持つ人にだけ、権限の理由と設定一覧が見える。継承を切る/戻すで見える範囲が変わる', async () => {
    const w = await world();
    const g = (await w.c.fin.get(`/api/nodes/${w.keiri}`)).body; expect(g.reasons).toBeUndefined(); // edit では出ない
    const m = (await w.c.admin.get(`/api/nodes/${w.keiri}`)).body; expect(m.acl).toEqual([{ principal: 'group:finance', allow: 'edit', deny: null }]);
    await w.c.admin.put(`/api/nodes/${w.keiri}/inherit`, { inherit: true });
    expect((await w.c.staff.get(`/api/nodes/${w.keiri}`)).body.level).toBe('view'); // 継承を戻したので全社員の閲覧が届く
    expect((await w.c.staff.put(`/api/nodes/${w.keiri}/inherit`, { inherit: false })).status).toBe(403);
  });
  it('特定の文書だけ隠す: 経理部の edit を継承するフォルダの中で、その文書にグループの拒否を付けると経理部にも見えない。同じノードでは個人への許可も拒否に勝てない。edit 以上だけ禁止すれば閲覧は残る', async () => {
    const w = await world();
    const secret = await w.node(w.c.fin, { parentId: w.keiri, kind: 'document', name: '役員報酬' });
    expect((await w.c.fin.get(`/api/nodes/${secret}`)).body.level).toBe('edit');
    await w.c.admin.put(`/api/nodes/${secret}/acl`, { entries: [{ principal: 'group:finance', deny: 'view' }, { principal: `user:${w.uid('fin')}`, allow: 'view' }] });
    expect((await w.c.fin.get(`/api/nodes/${secret}`)).status).toBe(404);
    await w.c.admin.put(`/api/nodes/${secret}/acl`, { entries: [{ principal: 'group:finance', deny: 'edit' }] });
    expect((await w.c.fin.get(`/api/nodes/${secret}`)).body.level).toBe('view');
  });

});

describe('移動・削除・復元', () => {
  it('移動: 移すものの manage と移動先の edit が必要。移動すると見える範囲が移動先に従う。ループ・同名・文書の下は不可', async () => {
    const w = await world();
    const sub = await w.node(w.c.admin, { parentId: w.eigyo, kind: 'folder', name: '2026' }); const doc = await w.node(w.c.admin, { parentId: sub, kind: 'document', name: '資料' });
    expect((await w.c.sales.get(`/api/nodes/${doc}`)).status).toBe(200);
    expect((await w.c.admin.put(`/api/nodes/${w.eigyo}/parent`, { parentId: sub })).status).toBe(422); // 自分の子孫の下
    expect((await w.c.admin.put(`/api/nodes/${doc}/parent`, { parentId: doc })).status).toBe(422);
    expect((await w.c.sales.put(`/api/nodes/${doc}/parent`, { parentId: w.keiri })).status).toBe(403); // sales は資料の manage を持たない(edit まで)
    expect((await w.c.admin.put(`/api/nodes/${doc}/parent`, { parentId: w.keiri })).status).toBe(200);
    expect((await w.c.sales.get(`/api/nodes/${doc}`)).status).toBe(404); // 経理の下になったので営業部には見えない
    expect((await w.c.fin.get(`/api/nodes/${doc}`)).status).toBe(200);
    await w.node(w.c.admin, { parentId: w.eigyo, kind: 'document', name: '資料' });
    expect((await w.c.admin.put(`/api/nodes/${doc}/parent`, { parentId: w.eigyo })).status).toBe(409);
  });
  it('削除はごみ箱へ(delete の権限が必要)。フォルダは中のすべてに delete がなければ 409。復元は親フォルダの manage か管理者', async () => {
    const w = await world();
    await w.c.admin.put(`/api/nodes/${w.eigyo}/acl`, { entries: [{ principal: 'group:sales', allow: 'delete' }] });
    const sub = await w.node(w.c.sales, { parentId: w.eigyo, kind: 'folder', name: '案件' }); const d1 = await w.node(w.c.sales, { parentId: sub, kind: 'document', name: 'a' }); const d2 = await w.node(w.c.sales, { parentId: sub, kind: 'document', name: 'b' });
    await w.c.admin.put(`/api/nodes/${d2}/acl`, { entries: [{ principal: 'group:sales', deny: 'delete' }] }); // b は削除不可
    const blocked = await w.c.sales.delete(`/api/nodes/${sub}`); expect(blocked.status).toBe(409); expect(blocked.body.error.details.blocked).toEqual([d2]);
    expect((await w.c.sales.delete(`/api/nodes/${d1}`)).status).toBe(200);
    expect((await w.c.sales.get(`/api/nodes/${d1}`)).status).toBe(404);
    expect((await w.c.staff.delete(`/api/nodes/${d2}`)).status).toBe(403);
    expect((await w.c.sales.post(`/api/nodes/${d1}/restore`, {})).status).toBe(403); // sales は親(案件)の manage を持たない
    expect((await w.c.admin.post(`/api/nodes/${d1}/restore`, {})).status).toBe(200); expect((await w.c.admin.post(`/api/nodes/${d1}/restore`, {})).status).toBe(409);
    expect((await w.c.sales.get(`/api/nodes/${d1}`)).status).toBe(200);
  });
});
