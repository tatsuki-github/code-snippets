import { describe, expect, it } from 'vitest';
import { previewWorkflowChanges } from './workflowChangePreview';

const grants = [{ connector: 'crm', resource: 'leads', actions: ['read', 'tag'] }, { connector: 'mail', resource: 'drafts', actions: ['create'] }];
const ch = (id: string, o: Partial<{ connector: string; environment: string; resource: string; action: string }> = {}) => ({ id, connector: 'crm', environment: 'sandbox', resource: 'leads', action: 'tag', ...o });

describe('previewWorkflowChanges（実行前に、変更の一覧と承認の要否を見せる）', () => {
  it('許可された変更だけを一覧にし、読み取り以外は承認が必要（approval: true）', () => {
    const r = previewWorkflowChanges([ch('c1', { action: 'read' }), ch('c2'), ch('c3', { connector: 'mail', resource: 'drafts', action: 'create' })], 'sandbox', grants);
    expect(r).toEqual([
      { id: 'c1', connector: 'crm', resource: 'leads', action: 'read', approval: false },
      { id: 'c2', connector: 'crm', resource: 'leads', action: 'tag', approval: true },
      { id: 'c3', connector: 'mail', resource: 'drafts', action: 'create', approval: true },
    ]);
  });
  it('一覧には環境や余計な項目を含めない（返すのは id・コネクタ・資源・操作・承認の要否だけ）', () => {
    const r = previewWorkflowChanges([{ ...ch('c1'), extra: 'secret' } as never], 'sandbox', grants);
    expect(Object.keys(r[0]!).sort()).toEqual(['action', 'approval', 'connector', 'id', 'resource']);
  });
  it('許可されていない操作・資源・コネクタが 1 つでもあれば全体を拒否（TypeError）', () => {
    expect(() => previewWorkflowChanges([ch('c1'), ch('c2', { action: 'delete' })], 'sandbox', grants)).toThrow(TypeError);
    expect(() => previewWorkflowChanges([ch('c1', { resource: 'deals' })], 'sandbox', grants)).toThrow(TypeError);
    expect(() => previewWorkflowChanges([ch('c1', { connector: 'billing' })], 'sandbox', grants)).toThrow(TypeError);
    expect(() => previewWorkflowChanges([ch('c1')], 'sandbox', [])).toThrow(TypeError);
  });
  it('対象の環境と違う変更（本番へ紛れ込み）・重複 id・空の id は拒否', () => {
    expect(() => previewWorkflowChanges([ch('c1', { environment: 'production' })], 'sandbox', grants)).toThrow(TypeError);
    expect(() => previewWorkflowChanges([ch('c1'), ch('c1')], 'sandbox', grants)).toThrow(TypeError);
    expect(() => previewWorkflowChanges([ch('')], 'sandbox', grants)).toThrow(TypeError);
  });
  it('環境名が空・変更が 0 件・101 件以上は TypeError', () => {
    expect(() => previewWorkflowChanges([ch('c1')], '', grants)).toThrow(TypeError);
    expect(() => previewWorkflowChanges([], 'sandbox', grants)).toThrow(TypeError);
    expect(() => previewWorkflowChanges(Array.from({ length: 101 }, (_, i) => ch(`c${i}`)), 'sandbox', grants)).toThrow(TypeError);
    expect(previewWorkflowChanges(Array.from({ length: 100 }, (_, i) => ch(`c${i}`)), 'sandbox', grants)).toHaveLength(100);
  });
});
