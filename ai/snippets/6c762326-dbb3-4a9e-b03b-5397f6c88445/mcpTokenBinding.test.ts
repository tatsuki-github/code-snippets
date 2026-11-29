import { describe, expect, it } from 'vitest';
import { authorizeMcpToolClaims } from './mcpTokenBinding';

const policy = { issuer: 'https://auth.example.com', resource: 'https://mcp.example.com/', scopes: ['tools:read'] };
const claims = (over = {}) => ({ iss: policy.issuer, aud: policy.resource, sub: 'user-1', exp: 2000, scope: 'tools:read tools:write', ...over });
const now = 1000;

describe('mcpTokenBinding', () => {
  it('発行元・宛先（この MCP サーバー）・有効期間・必要なスコープがそろえば許可し、利用者を返す', () => {
    expect(authorizeMcpToolClaims(claims(), policy, now)).toEqual({ kind: 'authorized', subject: 'user-1' });
    expect(authorizeMcpToolClaims(claims({ aud: [policy.resource] }), policy, now).kind).toBe('authorized');
  });
  it('別の発行元・別の宛先・宛先が複数（他のサーバー向けのトークンの使い回し）は denied', () => {
    expect(authorizeMcpToolClaims(claims({ iss: 'https://evil.example.com' }), policy, now).kind).toBe('denied');
    expect(authorizeMcpToolClaims(claims({ aud: 'https://other.example.com/' }), policy, now).kind).toBe('denied');
    expect(authorizeMcpToolClaims(claims({ aud: [policy.resource, 'https://other.example.com/'] }), policy, now).kind).toBe('denied');
  });
  it('期限切れ（ちょうども）・まだ有効でない（nbf が未来）・利用者なしは denied', () => {
    expect(authorizeMcpToolClaims(claims({ exp: 1000 }), policy, now).kind).toBe('denied');
    expect(authorizeMcpToolClaims(claims({ exp: 1001 }), policy, now).kind).toBe('authorized');
    expect(authorizeMcpToolClaims(claims({ nbf: 1001 }), policy, now).kind).toBe('denied');
    expect(authorizeMcpToolClaims(claims({ nbf: 1000 }), policy, now).kind).toBe('authorized');
    expect(authorizeMcpToolClaims(claims({ sub: '' }), policy, now).kind).toBe('denied');
  });
  it('スコープが足りない・無いときは、権限不足（insufficient-scope）として区別する', () => {
    expect(authorizeMcpToolClaims(claims({ scope: 'tools:write' }), policy, now).kind).toBe('insufficient-scope');
    expect(authorizeMcpToolClaims(claims({ scope: undefined }), policy, now).kind).toBe('insufficient-scope');
    expect(authorizeMcpToolClaims(claims({ scope: '' }), policy, now).kind).toBe('insufficient-scope');
    expect(authorizeMcpToolClaims(claims({ scope: 'tools:read bad"scope' }), policy, now).kind).toBe('insufficient-scope');
  });
  it('すべての必要スコープを要求する。方針が不正なら拒否する', () => {
    const two = { ...policy, scopes: ['a', 'b'] };
    expect(authorizeMcpToolClaims(claims({ scope: 'a' }), two, now).kind).toBe('insufficient-scope');
    expect(authorizeMcpToolClaims(claims({ scope: 'b a' }), two, now).kind).toBe('authorized');
    expect(() => authorizeMcpToolClaims(claims(), { ...policy, scopes: [] }, now)).toThrow(TypeError);
    expect(() => authorizeMcpToolClaims(claims(), { ...policy, issuer: '' }, now)).toThrow(TypeError);
    expect(() => authorizeMcpToolClaims(claims(), { ...policy, scopes: ['has space'] }, now)).toThrow(TypeError);
  });
});
