import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { SEQUENCES_SQL, issueNumber } from './lib/documentNumber';
import { accessibleNodes, can, effectiveLevel, wouldCreateCycle, type Effective, type Entry, type LevelName, type Node } from './lib/aclInherit';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'member' };
type Row = Record<string, any>;
export type AclIn = { principal: string; allow?: LevelName; deny?: LevelName };

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  db.exec(SEQUENCES_SQL);
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const unique = <T>(fn: () => T, msg: string) => { try { return fn(); } catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', msg); throw e; } };
  /** 全員が属する group:all と、所属グループ、本人 */
  const principals = (a: Actor): string[] => ['group:all', `user:${a.userId}`, ...(db.prepare('SELECT group_name FROM group_members WHERE user_id = ?').all(a.userId) as Row[]).map((r) => `group:${r.group_name}`)];
  const allNodes = (): Node[] => (db.prepare('SELECT id, parent_id, inherit FROM nodes WHERE deleted_at IS NULL').all() as Row[]).map((r) => ({ id: String(r.id), parentId: r.parent_id === null ? null : String(r.parent_id), inherit: r.inherit === 1 }));
  const allAcl = (): Entry[] => (db.prepare('SELECT node_id, principal, allow, deny FROM acl').all() as Row[]).map((r) => ({ nodeId: String(r.node_id), principal: r.principal, ...(r.allow ? { allow: r.allow } : {}), ...(r.deny ? { deny: r.deny } : {}) }));
  const node = (id: number, withDeleted = false) => { const r = db.prepare('SELECT * FROM nodes WHERE id = ?').get(id) as Row | undefined; if (!r || (!withDeleted && r.deleted_at)) throw new AppError('not_found', '見つかりません'); return r; };
  /** 管理者はすべて manage。それ以外は継承・許可・拒否から求める */
  const levelOf = (a: Actor, id: number, nodes = allNodes(), acl = allAcl()): Effective => a.role === 'admin' ? { level: 'manage', value: 4, reasons: [] } : effectiveLevel(nodes, acl, principals(a), String(id));
  /** 見えない(view 未満の)ノードは存在しないものとして 404、見えるが権限が足りなければ 403 */
  const need = (a: Actor, id: number, min: LevelName, nodes = allNodes(), acl = allAcl()): Effective => {
    const r = node(id); void r; const e = levelOf(a, id, nodes, acl);
    if (!can(e, 'view')) throw new AppError('not_found', '見つかりません');
    if (!can(e, min)) throw new AppError('forbidden', `${min} の権限が必要です(あなたの権限: ${e.level})`);
    return e;
  };

  const addGroup = (a: Actor, name: string, userIds: number[]) => write(a, () => {
    adminOnly(a);
    unique(() => db.prepare('INSERT INTO groups (name) VALUES (?)').run(name), '同じ名前のグループがあります');
    for (const u of new Set(userIds)) db.prepare('INSERT INTO group_members (group_name, user_id) VALUES (?, ?)').run(name, u);
    return { name, members: new Set(userIds).size };
  });
  /** ノードの作成。ルートは管理者のみ、それ以外は親フォルダの edit が必要。文書には書類番号(年ごとの連番)を振る */
  const create = (a: Actor, i: { parentId: number | null; kind: 'folder' | 'document'; name: string }) => write(a, () => {
    if (i.parentId === null) adminOnly(a);
    else { const p = node(i.parentId); if (p.kind !== 'folder') throw new AppError('invalid', '文書の下には作れません'); need(a, i.parentId, 'edit'); }
    const docNo = i.kind === 'document' ? issueNumber(db, { prefix: 'DOC', period: 'year', width: 5 }, now()).number : null;
    return unique(() => ({ id: Number(db.prepare('INSERT INTO nodes (parent_id, kind, name, doc_no, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(i.parentId, i.kind, i.name, docNo, a.userId, now().toISOString()).lastInsertRowid), docNo }), '同じ場所に同じ名前があります');
  });
  /** アクセス権の設定(置き換え)。manage が必要。principal は user:ID か group:名前 */
  const setAcl = (a: Actor, id: number, entries: AclIn[]) => write(a, () => {
    need(a, id, 'manage');
    const seen = new Set<string>();
    for (const e of entries) {
      if (!/^(user:\d+|group:[A-Za-z0-9_-]+)$/.test(e.principal)) throw new AppError('invalid', `principal が不正です: ${e.principal}`);
      if (!e.allow && !e.deny) throw new AppError('invalid', `allow か deny が必要です: ${e.principal}`);
      if (seen.has(e.principal)) throw new AppError('invalid', `同じ principal が重複しています: ${e.principal}`); seen.add(e.principal);
      if (e.principal.startsWith('group:') && e.principal !== 'group:all' && !db.prepare('SELECT 1 FROM groups WHERE name = ?').get(e.principal.slice(6))) throw new AppError('invalid', `グループが存在しません: ${e.principal}`);
    }
    db.prepare('DELETE FROM acl WHERE node_id = ?').run(id);
    for (const e of entries) db.prepare('INSERT INTO acl (node_id, principal, allow, deny) VALUES (?, ?, ?, ?)').run(id, e.principal, e.allow ?? null, e.deny ?? null);
    return { id, entries: entries.length };
  });
  const setInherit = (a: Actor, id: number, inherit: boolean) => write(a, () => { need(a, id, 'manage'); db.prepare('UPDATE nodes SET inherit = ? WHERE id = ?').run(inherit ? 1 : 0, id); return { id, inherit }; });
  /** ノードの詳細。manage の人には、どの設定で今の権限になったかの理由と設定一覧も返す */
  const get = (a: Actor, id: number) => {
    const nodes = allNodes(), acl = allAcl(); const e = need(a, id, 'view', nodes, acl); const n = node(id);
    const kids = (db.prepare('SELECT * FROM nodes WHERE parent_id = ? AND deleted_at IS NULL ORDER BY kind DESC, name').all(id) as Row[]).filter((k) => can(levelOf(a, k.id, nodes, acl), 'view')).map((k) => ({ id: k.id, kind: k.kind, name: k.name, docNo: k.doc_no }));
    const last = n.kind === 'document' ? (db.prepare('SELECT MAX(version) AS v FROM versions WHERE node_id = ?').get(id) as Row).v : null;
    return { id, kind: n.kind, name: n.name, docNo: n.doc_no, inherit: n.inherit === 1, level: e.level, version: last, children: kids,
      ...(can(e, 'manage') ? { reasons: e.reasons, acl: (db.prepare('SELECT principal, allow, deny FROM acl WHERE node_id = ? ORDER BY principal').all(id) as Row[]) } : {}) };
  };
  /** 見られるノードの木。権限はなくても、権限のある子孫への通り道のフォルダは名前だけ(traverseOnly)見せる */
  const tree = (a: Actor) => {
    const nodes = allNodes(), acl = allAcl(); const names = new Map((db.prepare('SELECT id, name, kind, parent_id FROM nodes WHERE deleted_at IS NULL').all() as Row[]).map((r) => [String(r.id), r]));
    if (a.role === 'admin') return nodes.map((n) => ({ id: Number(n.id), name: names.get(n.id)!.name, kind: names.get(n.id)!.kind, parentId: names.get(n.id)!.parent_id, level: 'manage', traverseOnly: false }));
    return accessibleNodes(nodes, acl, principals(a), { includeTraverse: true }).map((x) => ({ id: Number(x.id), name: names.get(x.id)!.name, kind: names.get(x.id)!.kind, parentId: names.get(x.id)!.parent_id, level: x.level, traverseOnly: x.traverseOnly }));
  };
  /** 版の追加(edit が必要)。直前の版と内容(sha256)が同じなら 409 */
  const addVersion = (a: Actor, id: number, i: { sha256: string; size: number }) => write(a, () => {
    const n = node(id); if (n.kind !== 'document') throw new AppError('invalid', 'フォルダには版がありません'); need(a, id, 'edit');
    const last = db.prepare('SELECT version, sha256 FROM versions WHERE node_id = ? ORDER BY version DESC LIMIT 1').get(id) as Row | undefined;
    if (last?.sha256 === i.sha256.toLowerCase()) throw new AppError('conflict', '直前の版と内容が同じです');
    const version = (last?.version ?? 0) + 1;
    db.prepare('INSERT INTO versions (node_id, version, sha256, size, uploaded_by, at) VALUES (?, ?, ?, ?, ?, ?)').run(id, version, i.sha256.toLowerCase(), i.size, a.userId, now().toISOString());
    return { id, version };
  });
  /** 移動: 移すノードの manage と移動先の edit が必要。自分の子孫の下・文書の下・同名がある場所は不可 */
  const move = (a: Actor, id: number, parentId: number | null) => write(a, () => {
    const nodes = allNodes(), acl = allAcl(); node(id); need(a, id, 'manage', nodes, acl);
    if (parentId === null) adminOnly(a); else { const p = node(parentId); if (p.kind !== 'folder') throw new AppError('invalid', '文書の下には移せません'); need(a, parentId, 'edit', nodes, acl); }
    if (wouldCreateCycle(nodes, String(id), parentId === null ? null : String(parentId))) throw new AppError('invalid', '自分自身または子孫の下には移せません');
    unique(() => db.prepare('UPDATE nodes SET parent_id = ? WHERE id = ?').run(parentId, id), '移動先に同じ名前があります');
    return { id, parentId };
  });
  /** 削除(ごみ箱へ): delete の権限が必要。フォルダは、中のすべてに delete の権限がなければ 409(権限のないものを巻き込まない) */
  const remove = (a: Actor, id: number) => write(a, () => {
    const nodes = allNodes(), acl = allAcl(); need(a, id, 'delete', nodes, acl);
    const sub: number[] = [id]; for (let i = 0; i < sub.length; i++) for (const r of db.prepare('SELECT id FROM nodes WHERE parent_id = ? AND deleted_at IS NULL').all(sub[i]!) as Row[]) sub.push(r.id);
    const blocked = sub.filter((x) => !can(levelOf(a, x, nodes, acl), 'delete'));
    if (blocked.length) throw new AppError('conflict', `削除できない項目が中にあります(${blocked.length} 件)`, { blocked });
    const t = now().toISOString(); for (const x of sub) db.prepare('UPDATE nodes SET deleted_at = ? WHERE id = ?').run(t, x);
    return { id, deleted: sub.length };
  });
  /** 復元: 管理者か、親フォルダの manage を持つ人。同名があれば 409 */
  const restore = (a: Actor, id: number) => write(a, () => {
    const n = node(id, true); if (!n.deleted_at) throw new AppError('conflict', '削除されていません');
    if (a.role !== 'admin') { if (n.parent_id === null) adminOnly(a); else need(a, n.parent_id, 'manage'); }
    unique(() => db.prepare('UPDATE nodes SET deleted_at = NULL WHERE id = ? OR (deleted_at = ? AND id != ?)').run(id, n.deleted_at, id), '同じ名前がすでにあります');
    return { id };
  });
  return { addGroup, create, setAcl, setInherit, get, tree, addVersion, move, remove, restore };
}
