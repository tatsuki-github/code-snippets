import { describe, expect, it } from 'vitest';
import { dueState, findDuplicates, normalizeTask, priorityScore, similarity, titleKey, type PriorityMap, type StatusMap, type Task } from '../scripts/catalog/biz-library/taskMerge';

const maps = { status: { 'to do': 'open', 'in progress': 'in_progress', blocked: 'blocked', done: 'done', closed: 'done' } as StatusMap, priority: { highest: 1, high: 2, medium: 3, low: 4, '1': 1, '4': 4 } as PriorityMap };
const now = Date.parse('2026-11-09T09:00:00+09:00'); const DAY = 86_400_000;
const mk = (o: Partial<Task> & { key: string }): Task => ({ source: o.key.split(':')[0]!, externalId: o.key.split(':')[1]!, title: 't', status: 'open', priority: 3, due: null, assignee: null, createdAt: null, updatedAt: null, blockedBy: [], url: null, warnings: [], ...o });

describe('normalizeTask', () => {
  it('状態・優先度・期限・担当者を共通の形に(大文字小文字・前後の空白・全角を吸収)。キーは ツール:ID', () => {
    const t = normalizeTask({ source: 'jira', externalId: 'ABC-1', title: '  請求書ＰＤＦ　の出力 ', status: ' In Progress ', priority: 'HIGH', due: '2026-11-10T00:00:00.000Z', assignee: ' Tanaka@Example.com ', createdAt: 5 }, maps);
    expect(t).toMatchObject({ key: 'jira:ABC-1', title: '請求書PDF の出力', status: 'in_progress', priority: 2, due: '2026-11-10', assignee: 'tanaka@example.com', createdAt: 5, warnings: [] });
    expect(normalizeTask({ source: 'x', externalId: '1', title: 't', priority: 1 }, maps).priority).toBe(1);
  });
  it('未知の状態・優先度・不正な期限は既定(open・3・null)にして警告に残す(黙って捨てない)。必須項目がなければ例外', () => {
    const t = normalizeTask({ source: 'x', externalId: '1', title: 't', status: 'Waiting', priority: 'urgent!!', due: 'そのうち' }, maps);
    expect(t).toMatchObject({ status: 'open', priority: 3, due: null }); expect(t.warnings).toEqual(['unknown status: Waiting', 'unknown priority: urgent!!', 'invalid due date: そのうち']);
    expect(normalizeTask({ source: 'x', externalId: '1', title: 't' }, maps).warnings).toEqual(['unknown status: (none)']);
    expect(() => normalizeTask({ source: '', externalId: '1', title: 't' }, maps)).toThrow(); expect(() => normalizeTask({ source: 'x', externalId: '', title: 't' }, maps)).toThrow();
  });
});

describe('similarity / findDuplicates', () => {
  it('ID・括弧・記号・全角半角・大文字小文字を無視して比べる', () => {
    expect(titleKey('[ABC-12] 請求書ＰＤＦの出力が、文字化けする！')).toBe('請求書pdfの出力が文字化けする');
    expect(similarity('[ABC-12] 請求書ＰＤＦの出力が文字化けする', '請求書PDFの出力が文字化けする (#45)')).toBe(1);
    expect(similarity('請求書PDFの出力が文字化けする', '請求書PDFの出力が文字化け')).toBeGreaterThan(0.9);
    expect(similarity('ログイン画面のバグ', '請求書の出力')).toBeLessThan(0.2); expect(similarity('', 'x')).toBe(0); expect(similarity('a', 'a')).toBe(1);
  });
  it('別のツールの似たタイトルを重複として、最初に作られたものを残す先にする。同じツール内は重複とみなさない。完了したものは既定で対象外', () => {
    const a = mk({ key: 'jira:A-1', title: '請求書PDFの出力が文字化けする', createdAt: 100 }), b = mk({ key: 'asana:9', title: '[Asana] 請求書ＰＤＦの出力が文字化け', createdAt: 50 }), c = mk({ key: 'jira:A-2', title: '請求書PDFの出力が文字化けする', createdAt: 200 });
    const g = findDuplicates([a, b, c]);
    expect(g).toHaveLength(1); expect(g[0]).toMatchObject({ keep: 'asana:9' }); expect(g[0]!.duplicates.sort()).toEqual(['jira:A-1', 'jira:A-2']);
    expect(findDuplicates([a, c])).toEqual([]); // 同じツール同士
    expect(findDuplicates([a, mk({ ...b, status: 'done' })])).toEqual([]); expect(findDuplicates([a, mk({ ...b, status: 'done' })], { ignoreDone: false })).toHaveLength(1);
  });
  it('閾値を変えられる。無関係なタスクはグループにならない。不正な閾値は例外', () => {
    const a = mk({ key: 'jira:1', title: '月次レポートの集計を直す' }), b = mk({ key: 'asana:1', title: '月次レポートの集計を確認する' });
    expect(findDuplicates([a, b], { threshold: 0.95 })).toEqual([]); expect(findDuplicates([a, b], { threshold: 0.6 })).toHaveLength(1);
    expect(findDuplicates([mk({ key: 'jira:2', title: 'ログイン画面のバグ' }), mk({ key: 'asana:2', title: '請求書の出力' })])).toEqual([]);
    expect(() => findDuplicates([], { threshold: 0 })).toThrow(); expect(() => findDuplicates([], { threshold: 1.5 })).toThrow();
  });
});

describe('dueState / priorityScore', () => {
  it('期限の状態(日本時間の暦日で数える): 昨日 overdue・今日 today・3 日以内 soon・それ以降 later・なし none', () => {
    const s = (d: string | null) => dueState(d, now);
    expect([s('2026-11-08'), s('2026-11-09'), s('2026-11-12'), s('2026-11-13'), s(null)]).toEqual([{ state: 'overdue', days: -1 }, { state: 'today', days: 0 }, { state: 'soon', days: 3 }, { state: 'later', days: 4 }, { state: 'none', days: null }]);
    expect(dueState('2026-11-09', Date.parse('2026-11-08T16:00:00Z'))).toEqual({ state: 'today', days: 0 }); // 08 日 16:00Z = 日本時間 09 日 01:00
  });
  it('スコア: 優先度 + 期限(超過は 10 + 3/日、最大 30)+ ブロックしている数 + 滞留。完了は 0。ブロック中は −10', () => {
    const s = (o: Partial<Task>, blocking = 0) => priorityScore(mk({ key: 'x:1', ...o }), now, blocking);
    expect([s({ priority: 1 }), s({ priority: 4 }), s({ priority: 2, due: '2026-11-09' }), s({ priority: 2, due: '2026-11-10' }), s({ priority: 3, due: '2026-11-08' }), s({ priority: 3, due: '2026-10-01' })]).toEqual([40, 10, 55, 45, 33, 50]);
    expect(s({ priority: 3 }, 2)).toBe(30); expect(s({ priority: 3 }, 9)).toBe(40);
    expect(s({ priority: 3, updatedAt: now - 14 * DAY })).toBe(25); expect(s({ priority: 3, updatedAt: now - 13 * DAY })).toBe(20);
    expect(s({ priority: 1, status: 'blocked' })).toBe(30); expect(s({ priority: 1, status: 'done', due: '2020-01-01' })).toBe(0);
  });
});
