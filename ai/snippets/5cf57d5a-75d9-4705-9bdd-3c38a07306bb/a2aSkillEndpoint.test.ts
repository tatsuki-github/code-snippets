import { describe, expect, it } from 'vitest';
import { selectA2ASkillEndpoint } from './a2aSkillEndpoint';

const origins = new Set(['https://agent.example.com']);
const card = (interfaces: { url: string; binding: string }[] = [{ url: 'https://agent.example.com/a2a', binding: 'jsonrpc' }, { url: 'https://agent.example.com/grpc', binding: 'grpc' }]) => ({ id: 'agent-1', skills: ['search'], interfaces });
const req = (over = {}) => ({ agent: 'agent-1', skill: 'search', binding: 'jsonrpc', origins, ...over });

describe('a2aSkillEndpoint', () => {
  it('エージェントカードの中から、要求した通信方式の接続先を 1 つ選ぶ', () => {
    expect(selectA2ASkillEndpoint(card(), req())).toBe('https://agent.example.com/a2a');
    expect(selectA2ASkillEndpoint(card(), req({ binding: 'grpc' }))).toBe('https://agent.example.com/grpc');
  });
  it('別のエージェント・カードにないスキル・対応する通信方式が無い・要求が空なら null', () => {
    expect(selectA2ASkillEndpoint(card(), req({ agent: 'other' }))).toBeNull();
    expect(selectA2ASkillEndpoint(card(), req({ skill: 'delete' }))).toBeNull();
    expect(selectA2ASkillEndpoint(card(), req({ binding: 'rest' }))).toBeNull();
    expect(selectA2ASkillEndpoint(card(), req({ skill: '' }))).toBeNull();
  });
  it('同じ接続先の重複は 1 つとして扱う。異なる接続先が複数あれば曖昧として拒否する', () => {
    const dup = [{ url: 'https://agent.example.com/a2a', binding: 'jsonrpc' }, { url: 'https://agent.example.com/a2a', binding: 'jsonrpc' }];
    expect(selectA2ASkillEndpoint(card(dup), req())).toBe('https://agent.example.com/a2a');
    const two = [{ url: 'https://agent.example.com/a', binding: 'jsonrpc' }, { url: 'https://agent.example.com/b', binding: 'jsonrpc' }];
    expect(() => selectA2ASkillEndpoint(card(two), req())).toThrow('Ambiguous');
  });
  it('信頼する接続元（origin）でない・クエリやフラグメントつきの接続先は拒否する', () => {
    expect(() => selectA2ASkillEndpoint(card([{ url: 'https://evil.example.com/a2a', binding: 'jsonrpc' }]), req())).toThrow('Untrusted');
    expect(() => selectA2ASkillEndpoint(card([{ url: 'https://agent.example.com/a2a?token=x', binding: 'jsonrpc' }]), req())).toThrow('Untrusted');
    expect(() => selectA2ASkillEndpoint(card([{ url: 'https://agent.example.com/a2a#x', binding: 'jsonrpc' }]), req())).toThrow('Untrusted');
  });
  it('内部アドレス・http の接続先は拒否する', () => {
    for (const url of ['http://agent.example.com/a2a', 'https://127.0.0.1/a2a', 'https://localhost/a2a', 'https://169.254.169.254/latest'])
      expect(() => selectA2ASkillEndpoint(card([{ url, binding: 'jsonrpc' }]), req({ origins: new Set([new URL(url).origin]) })), url).toThrow('Unsafe');
  });
  it('要求した通信方式以外の接続先が危険でも、それは調べない（選ばないので）', () => {
    const mixed = [{ url: 'https://agent.example.com/a2a', binding: 'jsonrpc' }, { url: 'http://10.0.0.1/x', binding: 'grpc' }];
    expect(selectA2ASkillEndpoint(card(mixed), req())).toBe('https://agent.example.com/a2a');
  });
});
