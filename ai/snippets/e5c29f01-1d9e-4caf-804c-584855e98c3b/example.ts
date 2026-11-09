import { dueState, findDuplicates, normalizeTask, priorityScore, similarity, type StatusMap, type PriorityMap } from './taskMerge';

const jira = { status: { 'to do': 'open', 'in progress': 'in_progress', done: 'done' } as StatusMap, priority: { highest: 1, high: 2, medium: 3, low: 4 } as PriorityMap };
const asana = { status: { incomplete: 'open', completed: 'done' } as StatusMap, priority: { '': 3 } as PriorityMap };
const a = normalizeTask({ source: 'jira', externalId: 'ABC-12', title: '[ABC-12] 請求書ＰＤＦの出力が文字化けする', status: 'In Progress', priority: 'High', due: '2026-11-10', createdAt: 1 }, jira);
const b = normalizeTask({ source: 'asana', externalId: '9001', title: '請求書PDFの出力が文字化け', status: 'incomplete', createdAt: 2 }, asana);
console.log(similarity(a.title, b.title), findDuplicates([a, b])); // 別ツールの同じ依頼 → ABC-12 を残す
const now = Date.parse('2026-11-09T09:00:00+09:00');
console.log(dueState(a.due, now), priorityScore(a, now, 2)); // 期限は明日 → soon、優先度 2(30) + 期限 15 + ブロック 10 = 55
