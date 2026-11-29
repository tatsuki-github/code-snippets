import { describe, expect, it } from 'vitest';
import { admitWorkflowApprovalForm } from './workflowApprovalForm';

const form = { id: 'f1', revision: 2, fields: [{ id: 'decision', required: true, options: ['approve', 'reject'] }, { id: 'comment', required: false, maxChars: 10 }] };
const sub = (values: Record<string, unknown>, over = {}) => ({ id: 'f1', revision: 2, values, ...over });

describe('workflowApprovalForm', () => {
  it('フォームの定義に合う回答だけを、項目名→値で返す。任意の項目は空なら省く', () => {
    expect(admitWorkflowApprovalForm(form, sub({ decision: 'approve', comment: '了解' }))).toEqual({ decision: 'approve', comment: '了解' });
    expect(admitWorkflowApprovalForm(form, sub({ decision: 'reject', comment: '' }))).toEqual({ decision: 'reject' });
    expect(admitWorkflowApprovalForm(form, sub({ decision: 'reject' }))).toEqual({ decision: 'reject' });
  });
  it('別のフォーム・古い版（フォームが更新された後の回答）は拒否する', () => {
    expect(() => admitWorkflowApprovalForm(form, sub({ decision: 'approve' }, { revision: 1 }))).toThrow('Stale workflow form');
    expect(() => admitWorkflowApprovalForm(form, sub({ decision: 'approve' }, { id: 'other' }))).toThrow('Stale workflow form');
  });
  it('定義にない項目が混じった回答は拒否する', () => {
    expect(() => admitWorkflowApprovalForm(form, sub({ decision: 'approve', admin: 'true' }))).toThrow('Unknown workflow form field');
  });
  it('必須の欠落・空白だけ・選択肢にない値・文字列でない値・長すぎる値は拒否する', () => {
    for (const values of [{}, { decision: ' ' }, { decision: 'maybe' }, { decision: 1 }, { decision: 'approve', comment: 'x'.repeat(11) }, { decision: 'approve', comment: 5 }])
      expect(() => admitWorkflowApprovalForm(form, sub(values)), JSON.stringify(values)).toThrow('Invalid workflow form answer');
  });
  it('項目の既定の長さ上限は 500 文字。フォーム定義が不正（ID の重複・形式・上限）なら拒否する', () => {
    const f = { id: 'f', revision: 1, fields: [{ id: 'note', required: true }] };
    expect(admitWorkflowApprovalForm(f, { id: 'f', revision: 1, values: { note: 'x'.repeat(500) } }).note).toHaveLength(500);
    expect(() => admitWorkflowApprovalForm(f, { id: 'f', revision: 1, values: { note: 'x'.repeat(501) } })).toThrow('Invalid workflow form answer');
    expect(() => admitWorkflowApprovalForm({ ...f, fields: [f.fields[0]!, f.fields[0]!] }, { id: 'f', revision: 1, values: {} })).toThrow('Unknown workflow form field');
    expect(() => admitWorkflowApprovalForm({ ...f, fields: [{ id: 'Bad Id', required: false }] }, { id: 'f', revision: 1, values: {} })).toThrow('Invalid workflow form field');
    expect(() => admitWorkflowApprovalForm({ ...f, fields: [{ id: 'a', required: false, maxChars: 2001 }] }, { id: 'f', revision: 1, values: {} })).toThrow('Invalid workflow form field');
  });
});
