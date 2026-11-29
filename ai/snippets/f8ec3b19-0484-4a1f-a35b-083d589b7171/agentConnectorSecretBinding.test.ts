import { describe, expect, it } from 'vitest';
import { resolveAgentConnectorSecret } from './agentConnectorSecretBinding';

const b = (over = {}) => ({ tenant: 't1', connector: 'crm', action: 'read', origin: 'https://api.example.com', reference: 'vault/crm-read', expiresAt: 2000, ...over });
const req = (over = {}) => ({ tenant: 't1', connector: 'crm', action: 'read', url: 'https://api.example.com/v1/customers?id=1', ...over });

describe('agentConnectorSecretBinding', () => {
  it('テナント・コネクタ・操作・接続先が一致する有効な束縛の参照名を返す', () => {
    expect(resolveAgentConnectorSecret([b()], req(), 1000)).toEqual({ origin: 'https://api.example.com', reference: 'vault/crm-read' });
  });
  it('接続先（origin）が違えば秘密を渡さない（別ホスト・別ポート・http）', () => {
    expect(() => resolveAgentConnectorSecret([b()], req({ url: 'https://evil.example.com/' }), 1000)).toThrow('No unique');
    expect(() => resolveAgentConnectorSecret([b()], req({ url: 'https://api.example.com:8443/' }), 1000)).toThrow('No unique');
    expect(() => resolveAgentConnectorSecret([b()], req({ url: 'http://api.example.com/' }), 1000)).toThrow('Invalid connector destination');
  });
  it('他テナント・別操作・期限切れの束縛は使えない', () => {
    expect(() => resolveAgentConnectorSecret([b({ tenant: 't2' })], req(), 1000)).toThrow('No unique');
    expect(() => resolveAgentConnectorSecret([b({ action: 'write' })], req(), 1000)).toThrow('No unique');
    expect(() => resolveAgentConnectorSecret([b()], req(), 2000)).toThrow('No unique');
  });
  it('候補が 2 件以上ある曖昧さは拒否する', () => {
    expect(() => resolveAgentConnectorSecret([b(), b({ reference: 'vault/other' })], req(), 1000)).toThrow('No unique');
  });
  it('資格情報つき・フラグメントつき URL と、不正な参照名は拒否する', () => {
    expect(() => resolveAgentConnectorSecret([b()], req({ url: 'https://u:p@api.example.com/' }), 1000)).toThrow('Invalid connector destination');
    expect(() => resolveAgentConnectorSecret([b()], req({ url: 'https://api.example.com/#x' }), 1000)).toThrow('Invalid connector destination');
    expect(() => resolveAgentConnectorSecret([b({ reference: '../etc/passwd' })], req(), 1000)).toThrow('No unique');
  });
});
