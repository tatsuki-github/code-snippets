import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { matchSlsaSubject } from './slsaSubjectMatch';

const bytes = new TextEncoder().encode('artifact-bytes');
const sha = createHash('sha256').update(bytes).digest('hex');
const policy = { builder: 'https://ci.example.com/builder@v1', buildType: 'https://example.com/build/v1' };
const statement = (over: Record<string, unknown> = {}) => ({
  _type: 'https://in-toto.io/Statement/v1', predicateType: 'https://slsa.dev/provenance/v1',
  subject: [{ name: 'app.tar.gz', digest: { sha256: sha } }],
  predicate: { runDetails: { builder: { id: policy.builder } }, buildDefinition: { buildType: policy.buildType } }, ...over,
});

describe('slsaSubjectMatch', () => {
  it('信頼する構築元・構築方法の来歴で、成果物の名前と SHA-256 が一致すれば matched', async () => {
    expect(await matchSlsaSubject(statement(), 'app.tar.gz', bytes, policy)).toEqual({ name: 'app.tar.gz', builder: policy.builder, matched: true });
  });
  it('成果物が書き換わっていれば matched=false', async () => {
    expect((await matchSlsaSubject(statement(), 'app.tar.gz', new TextEncoder().encode('tampered'), policy)).matched).toBe(false);
  });
  it('構築元・構築方法が方針と違う、または来歴の種類が違うものは拒否する', async () => {
    const other = { runDetails: { builder: { id: 'https://evil.example.com' } }, buildDefinition: { buildType: policy.buildType } };
    await expect(matchSlsaSubject(statement({ predicate: other }), 'app.tar.gz', bytes, policy)).rejects.toThrow('Untrusted SLSA statement');
    await expect(matchSlsaSubject(statement(), 'app.tar.gz', bytes, { ...policy, buildType: 'other' })).rejects.toThrow('Untrusted SLSA statement');
    await expect(matchSlsaSubject(statement({ _type: 'x' }), 'app.tar.gz', bytes, policy)).rejects.toThrow(TypeError);
    await expect(matchSlsaSubject(statement({ predicateType: 'https://slsa.dev/provenance/v0.2' }), 'app.tar.gz', bytes, policy)).rejects.toThrow(TypeError);
  });
  it('対象の名前が無い・重複している・ダイジェストの形式が違う場合は拒否する', async () => {
    await expect(matchSlsaSubject(statement(), 'other.tar.gz', bytes, policy)).rejects.toThrow('Missing, ambiguous or invalid');
    const dup = statement({ subject: [{ name: 'a', digest: { sha256: sha } }, { name: 'a', digest: { sha256: sha } }] });
    await expect(matchSlsaSubject(dup, 'a', bytes, policy)).rejects.toThrow('Missing, ambiguous or invalid');
    await expect(matchSlsaSubject(statement({ subject: [{ name: 'a', digest: { sha256: sha.toUpperCase() } }] }), 'a', bytes, policy)).rejects.toThrow(TypeError);
    await expect(matchSlsaSubject(statement({ subject: [{ name: 'a', digest: {} }] }), 'a', bytes, policy)).rejects.toThrow(TypeError);
  });
  it('部分ビュー（subarray）でも、そのビューの範囲だけを検証する', async () => {
    const big = new Uint8Array([7, ...bytes, 7]);
    expect((await matchSlsaSubject(statement(), 'app.tar.gz', big.subarray(1, 1 + bytes.length), policy)).matched).toBe(true);
  });
});
