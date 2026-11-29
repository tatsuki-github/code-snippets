import { describe, expect, it } from 'vitest';
import { decideDocAiIntake } from './docAiIntakeIdentity';

const h = (c: string) => c.repeat(64);
const row = (externalId: string, c: string, tenant = 't1') => ({ tenant, externalId, sha256: h(c) });

describe('docAiIntakeIdentity', () => {
  it('同じ外部 ID・同じ内容は重複', () => {
    expect(decideDocAiIntake([row('inv-1', 'a')], row('inv-1', 'a'))).toEqual({ kind: 'duplicate' });
  });
  it('同じ外部 ID で内容が違えば、新しい版として確認に回す', () => {
    expect(decideDocAiIntake([row('inv-1', 'a')], row('inv-1', 'b'))).toEqual({ kind: 'review-version' });
  });
  it('新しい外部 ID は作成。同じ内容のファイルが既にあれば実体を再利用する', () => {
    expect(decideDocAiIntake([row('inv-1', 'a')], row('inv-2', 'b'))).toEqual({ kind: 'create', reuseBlob: false });
    expect(decideDocAiIntake([row('inv-1', 'a')], row('inv-2', 'a'))).toEqual({ kind: 'create', reuseBlob: true });
  });
  it('他のテナントの履歴は見ない（同じ内容でも再利用しない）', () => {
    expect(decideDocAiIntake([row('inv-1', 'a', 't2')], row('inv-1', 'a'))).toEqual({ kind: 'create', reuseBlob: false });
  });
  it('不正な識別子・壊れた索引は拒否する', () => {
    expect(() => decideDocAiIntake([], { tenant: 't1', externalId: '', sha256: h('a') })).toThrow(TypeError);
    expect(() => decideDocAiIntake([], { tenant: 't1', externalId: 'x', sha256: 'short' })).toThrow(TypeError);
    expect(() => decideDocAiIntake([row('x', 'a'), row('x', 'b')], row('y', 'c'))).toThrow(TypeError);
  });
});
