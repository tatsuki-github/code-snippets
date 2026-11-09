import { baseWorld } from './base';
export { PW, jst } from './base';
const JIRA = { status: { 'To Do': 'open', 'In Progress': 'in_progress', Blocked: 'blocked', Done: 'done' }, priority: { Highest: 1, High: 2, Medium: 3, Low: 4 } };
const ASANA = { status: { incomplete: 'open', completed: 'done' }, priority: { '': 3 } };
/** 2026-11-09(月) 09:00 */
export async function world(start = '2026-11-09T09:00:00') {
  const w = await baseWorld(start, [['admin@x.example.com', 'admin'], ['tanaka@example.com', 'member'], ['sato@example.com', 'member']]);
  const admin = w.clients['admin@x.example.com']!; const tanaka = w.clients['tanaka@example.com']!; const sato = w.clients['sato@example.com']!;
  await admin.put('/api/sources/jira', JIRA); await admin.put('/api/sources/asana', ASANA);
  const jira = (extra: object[] = []) => [
    { source: 'jira', externalId: 'ABC-1', title: '[ABC-1] 請求書PDFの出力が文字化けする', status: 'In Progress', priority: 'High', due: '2026-11-10', assignee: 'tanaka@example.com', createdAt: 200 },
    { source: 'jira', externalId: 'ABC-2', title: 'ログイン画面のバグ', status: 'To Do', priority: 'Highest', due: '2026-11-08', assignee: 'Tanaka@example.com', createdAt: 210, blockedBy: ['ABC-1'] },
    { source: 'jira', externalId: 'ABC-3', title: '月次レポートの集計', status: 'Done', priority: 'Low', assignee: 'sato@example.com', createdAt: 220 }, ...extra];
  const asana = [{ source: 'asana', externalId: '9001', title: '請求書ＰＤＦの出力が文字化け', status: 'incomplete', assignee: 'tanaka@example.com', createdAt: 100 }];
  const sync = (src: string, tasks: object[], mode = 'partial') => admin.post(`/api/sync/${src}`, { tasks, mode });
  return { ...w, admin, tanaka, sato, jira, asana, sync };
}
