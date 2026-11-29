import { describe, expect, it } from 'vitest';
import { applyWorkflowHumanCorrection } from './workflowHumanCorrection';

const draft = { id: 'd1', revision: 3, data: { company: '山田商事', note: '要確認', amount: 1200 } };
const allowed = new Set(['company', 'note', 'memo']);

describe('applyWorkflowHumanCorrection（人が下書きを直して、ワークフローを再開する）', () => {
  it('許可された項目を直し、版を 1 つ進め、再開用のキー（下書き ID と新しい版）を返す', () => {
    const r = applyWorkflowHumanCorrection(draft, 3, { company: '山田商事株式会社' }, allowed);
    expect(r.data).toEqual({ company: '山田商事株式会社', note: '要確認', amount: 1200 });
    expect(r.revision).toBe(4);
    expect(r.resumeKey).toBe(JSON.stringify(['d1', 4]));
  });
  it('null を渡した項目は削除する（JSON Merge Patch）。新しい項目も足せる。元の下書きは書き換えない', () => {
    const r = applyWorkflowHumanCorrection(draft, 3, { note: null, memo: '確認済み' }, allowed);
    expect(r.data).toEqual({ company: '山田商事', amount: 1200, memo: '確認済み' });
    expect(draft.data.note).toBe('要確認');
    expect(draft.revision).toBe(3);
  });
  it('版が古い（画面を開いた後に別の人が直した）なら TypeError。二重送信も同じ版では 2 回目が拒否される', () => {
    expect(() => applyWorkflowHumanCorrection(draft, 2, { note: 'x' }, allowed)).toThrow(TypeError);
    expect(() => applyWorkflowHumanCorrection(draft, 4, { note: 'x' }, allowed)).toThrow(TypeError);
    const first = applyWorkflowHumanCorrection(draft, 3, { note: 'x' }, allowed);
    expect(() => applyWorkflowHumanCorrection({ ...draft, revision: first.revision, data: first.data as { [key: string]: never } }, 3, { note: 'y' }, allowed)).toThrow(TypeError);
  });
  it('許可されていない項目（金額など）の修正・空の修正・項目名の形式違反は TypeError', () => {
    expect(() => applyWorkflowHumanCorrection(draft, 3, { amount: '1' }, allowed)).toThrow(TypeError);
    expect(() => applyWorkflowHumanCorrection(draft, 3, {}, allowed)).toThrow(TypeError);
    expect(() => applyWorkflowHumanCorrection(draft, 3, { Company: 'x' }, new Set(['Company']))).toThrow(TypeError);
    expect(() => applyWorkflowHumanCorrection(draft, 3, { '1a': 'x' }, new Set(['1a']))).toThrow(TypeError);
    expect(() => applyWorkflowHumanCorrection(draft, 3, { company: 'x', amount: 'y' }, allowed)).toThrow(TypeError); // 1 つでも不許可なら全体を拒否
  });
  it('値が空白だけ・長すぎる・文字列でないものは TypeError（null は可）', () => {
    expect(() => applyWorkflowHumanCorrection(draft, 3, { note: '   ' }, allowed)).toThrow(TypeError);
    expect(() => applyWorkflowHumanCorrection(draft, 3, { note: 'x'.repeat(1001) }, allowed)).toThrow(TypeError);
    expect(() => applyWorkflowHumanCorrection(draft, 3, { note: 5 as unknown as string }, allowed)).toThrow(TypeError);
    expect(applyWorkflowHumanCorrection(draft, 3, { note: 'x'.repeat(1000) }, allowed).revision).toBe(4);
  });
  it('下書きが不正（id なし・版が 0 以下）なら TypeError', () => {
    expect(() => applyWorkflowHumanCorrection({ ...draft, id: '' }, 3, { note: 'x' }, allowed)).toThrow(TypeError);
    expect(() => applyWorkflowHumanCorrection({ ...draft, revision: 0 }, 0, { note: 'x' }, allowed)).toThrow(TypeError);
  });
});
