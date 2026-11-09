import { describe, expect, it } from 'vitest';
import { world } from './helpers';

describe('同期', () => {
  it('ツールの状態・優先度を共通の形に。何度同期しても重複しない(更新は反映)。管理者だけ。未登録の連携元は 404、連携元の違うタスクは 422', async () => {
    const w = await world();
    expect((await w.sync('jira', w.jira())).body).toEqual({ inserted: 3, updated: 0, archived: 0, withWarnings: 0 });
    expect((await w.sync('jira', w.jira())).body).toMatchObject({ inserted: 0, updated: 3 });
    const changed = w.jira().map((t: any) => (t.externalId === 'ABC-1' ? { ...t, status: 'Done' } : t));
    await w.sync('jira', changed);
    expect((await w.admin.get('/api/tasks?includeDone=1')).body.find((t: any) => t.key === 'jira:ABC-1').status).toBe('done');
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM tasks').get() as any).n).toBe(3);
    expect((await w.tanaka.post('/api/sync/jira', { tasks: [] })).status).toBe(403);
    expect((await w.sync('github', [])).status).toBe(404);
    expect((await w.sync('jira', [{ source: 'asana', externalId: '1', title: 'x' }])).status).toBe(422);
  });
  it('未知の状態・優先度は既定(open・3)にして警告に残す。全件同期はツール側から消えたタスクを archived にして一覧から外す', async () => {
    const w = await world();
    const r = await w.sync('jira', [{ source: 'jira', externalId: 'ABC-9', title: '不明な状態', status: 'Waiting for QA', priority: 'Urgent' }, ...w.jira()]);
    expect(r.body.withWarnings).toBe(1);
    const t = (await w.admin.get('/api/tasks')).body.find((x: any) => x.key === 'jira:ABC-9');
    expect(t).toMatchObject({ status: 'open', priority: 3 }); expect(t.warnings).toEqual(['unknown status: Waiting for QA', 'unknown priority: Urgent']);
    expect((await w.sync('jira', w.jira(), 'full')).body.archived).toBe(1);
    expect((await w.admin.get('/api/tasks')).body.some((x: any) => x.key === 'jira:ABC-9')).toBe(false);
    await w.sync('jira', [{ source: 'jira', externalId: 'ABC-9', title: '戻ってきた', status: 'To Do' }]); // 再び現れたら復活
    expect((await w.admin.get('/api/tasks')).body.some((x: any) => x.key === 'jira:ABC-9')).toBe(true);
  });
});

describe('急ぎ順の一覧', () => {
  it('スコア: ABC-2(最優先 40 + 期限超過 1 日 13 = 53)> ABC-1(優先度 2 の 30 + 期限が明日 15 + ABC-2 を止めている 5 = 50)> 請求書(20)。完了は既定で出ない', async () => {
    const w = await world(); await w.sync('jira', w.jira()); await w.sync('asana', w.asana);
    const r = (await w.admin.get('/api/tasks')).body;
    expect(r.map((t: any) => [t.key, t.score])).toEqual([['jira:ABC-2', 53], ['jira:ABC-1', 50], ['asana:9001', 20]]);
    expect(r[0]).toMatchObject({ dueState: 'overdue', priority: 1 }); expect(r[1]).toMatchObject({ dueState: 'soon', blocking: 1 });
    expect((await w.admin.get('/api/tasks?includeDone=1')).body.map((t: any) => t.key)).toContain('jira:ABC-3');
    expect((await w.admin.get('/api/tasks?status=done')).body.map((t: any) => t.key)).toEqual(['jira:ABC-3']);
    expect((await w.admin.get('/api/tasks?source=asana')).body).toHaveLength(1);
  });
  it('自分のタスク: メールアドレスの大文字小文字を問わず、急ぎ順。他の人のものは出ない', async () => {
    const w = await world(); await w.sync('jira', w.jira()); await w.sync('asana', w.asana);
    expect((await w.tanaka.get('/api/my/tasks')).body.map((t: any) => t.key)).toEqual(['jira:ABC-2', 'jira:ABC-1', 'asana:9001']);
    expect((await w.sato.get('/api/my/tasks')).body).toEqual([]); // sato のタスクは完了済みだけ
  });
  it('ブロックされているタスク(blocked)は −10。ブロックしているタスクが完了したらブロック数の加点も消える', async () => {
    const w = await world();
    await w.sync('jira', [{ source: 'jira', externalId: 'B-1', title: '止まっている', status: 'Blocked', priority: 'Highest', assignee: 'a@x.com' }, { source: 'jira', externalId: 'B-2', title: '先にやる', status: 'To Do', priority: 'Medium', blockedBy: [] }]);
    expect((await w.admin.get('/api/tasks')).body.find((t: any) => t.key === 'jira:B-1').score).toBe(30);
    await w.sync('jira', [{ source: 'jira', externalId: 'B-3', title: '待ち', status: 'To Do', priority: 'Medium', blockedBy: ['B-2'] }]);
    expect((await w.admin.get('/api/tasks')).body.find((t: any) => t.key === 'jira:B-2')).toMatchObject({ blocking: 1, score: 25 });
    await w.sync('jira', [{ source: 'jira', externalId: 'B-3', title: '待ち', status: 'Done', priority: 'Medium', blockedBy: ['B-2'] }]);
    expect((await w.admin.get('/api/tasks')).body.find((t: any) => t.key === 'jira:B-2')).toMatchObject({ blocking: 0, score: 20 });
  });
});

describe('重複', () => {
  it('別ツールの同じ依頼を候補に(最初に作られたものを残す先に)。まとめると一覧から隠れ(消さない)、元に戻せる。同じツール内は候補にならない', async () => {
    const w = await world(); await w.sync('jira', w.jira([{ source: 'jira', externalId: 'ABC-7', title: '請求書PDFの出力が文字化けする', status: 'To Do', createdAt: 300 }])); await w.sync('asana', w.asana);
    const g = (await w.admin.get('/api/duplicates')).body;
    expect(g).toHaveLength(1); expect(g[0]).toMatchObject({ keep: 'asana:9001' }); expect(g[0].duplicates.sort()).toEqual(['jira:ABC-1', 'jira:ABC-7']);
    expect((await w.admin.post('/api/duplicates/merge', { keep: 'asana:9001', duplicates: ['jira:ABC-1', 'jira:ABC-7'] })).body).toEqual({ keep: 'asana:9001', merged: 2 });
    const keys = (await w.admin.get('/api/tasks')).body.map((t: any) => t.key); expect(keys).not.toContain('jira:ABC-1'); expect(keys).toContain('asana:9001');
    expect((w.db.prepare('SELECT COUNT(*) AS n FROM tasks').get() as any).n).toBe(5); // 消していない
    expect((await w.admin.get('/api/duplicates')).body).toEqual([]);
    expect((await w.admin.delete(`/api/duplicates/${encodeURIComponent('jira:ABC-1')}`)).status).toBe(200);
    expect((await w.admin.get('/api/tasks')).body.map((t: any) => t.key)).toContain('jira:ABC-1');
    expect((await w.admin.delete(`/api/duplicates/${encodeURIComponent('jira:ABC-1')}`)).status).toBe(404);
  });
  it('まとめの検証: 存在しない・自分自身・すでにまとめ済み・まとめ先がまとめ済みは拒否。管理者だけ', async () => {
    const w = await world(); await w.sync('jira', w.jira()); await w.sync('asana', w.asana);
    const m = (b: object, c = w.admin) => c.post('/api/duplicates/merge', b);
    expect((await m({ keep: 'jira:NOPE', duplicates: ['jira:ABC-1'] })).status).toBe(404); expect((await m({ keep: 'jira:ABC-1', duplicates: ['jira:NOPE'] })).status).toBe(404);
    expect((await m({ keep: 'jira:ABC-1', duplicates: ['jira:ABC-1'] })).status).toBe(422);
    expect((await m({ keep: 'asana:9001', duplicates: ['jira:ABC-1'] }, w.tanaka)).status).toBe(403);
    expect((await m({ keep: 'asana:9001', duplicates: ['jira:ABC-1'] })).status).toBe(201);
    expect((await m({ keep: 'asana:9001', duplicates: ['jira:ABC-1'] })).status).toBe(409); expect((await m({ keep: 'jira:ABC-1', duplicates: ['jira:ABC-2'] })).status).toBe(409);
    expect((w.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE table_name = 'tasks'").get() as any).n).toBe(1);
  });
});
