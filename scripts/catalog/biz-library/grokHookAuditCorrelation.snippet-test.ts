import { describe, expect, it } from 'vitest';
import { correlateGrokHookAudit } from './grokHookAuditCorrelation';

const rec = (request: string, application = 'prod', reference?: string, tenant = 't1') => ({ tenant, request, application, ...(reference ? { reference } : {}) });
const ev = (request: string, event: 'denied' | 'failed_open' | 'failed_closed' = 'denied', tenant = 't1') => ({ tenant, request, event });

describe('grokHookAuditCorrelation', () => {
  it('フックの事象を、リクエストの記録と突き合わせて、参照番号つきで返す', () => {
    expect(correlateGrokHookAudit([rec('r1', 'prod', 'REF-1')], [ev('r1', 'failed_closed')])).toEqual([{ tenant: 't1', request: 'r1', event: 'failed_closed', matched: true, reference: 'REF-1' }]);
  });
  it('記録の無い事象は matched=false で残す（見落とさない）', () => {
    expect(correlateGrokHookAudit([], [ev('r9')])).toEqual([{ tenant: 't1', request: 'r9', event: 'denied', matched: false, reference: null }]);
  });
  it('設定確認用（config-test）のリクエストの事象は除く', () => {
    expect(correlateGrokHookAudit([rec('r1', 'config-test')], [ev('r1'), ev('r2')]).map((x) => x.request)).toEqual(['r2']);
  });
  it('参照番号が安全な形式でなければ出さない（ログや画面への混入を防ぐ）', () => {
    expect(correlateGrokHookAudit([rec('r1', 'prod', 'bad ref!')], [ev('r1')])[0]!.reference).toBeNull();
    expect(correlateGrokHookAudit([rec('r1', 'prod', 'x'.repeat(51))], [ev('r1')])[0]!.reference).toBeNull();
    expect(correlateGrokHookAudit([rec('r1', 'prod', 'a.b:c/d-e_1')], [ev('r1')])[0]!.reference).toBe('a.b:c/d-e_1');
  });
  it('テナントが違えば同じリクエスト ID でも別物として扱う', () => {
    const r = correlateGrokHookAudit([rec('r1', 'prod', 'REF-A', 't1')], [ev('r1', 'denied', 't2')]);
    expect(r[0]).toMatchObject({ matched: false, reference: null });
  });
  it('記録の重複・テナントやリクエスト ID の欠落は拒否する', () => {
    expect(() => correlateGrokHookAudit([rec('r1'), rec('r1')], [])).toThrow('duplicate');
    expect(() => correlateGrokHookAudit([rec('')], [])).toThrow();
    expect(() => correlateGrokHookAudit([rec('r1', 'prod', undefined, '')], [])).toThrow();
  });
});
