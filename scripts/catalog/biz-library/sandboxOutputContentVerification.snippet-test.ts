import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { validateSandboxArtifact } from './sandboxOutputContentVerification';

const bytes = new TextEncoder().encode('{"ok":true}');
const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const declared = (over = {}) => ({ job: 'job-1', key: 'report.json', mime: 'application/json', digest, size: bytes.length, ...over });
const transfer = (over = {}) => ({ job: 'job-1', key: 'report.json', mime: 'application/json', bytes, ...over });

describe('sandboxOutputContentVerification', () => {
  it('宣言（ジョブ・名前・種類・ダイジェスト・サイズ）と受け取った中身が一致すれば、名前・ダイジェスト・サイズを返す', async () => {
    expect(await validateSandboxArtifact(declared(), transfer(), 1000)).toEqual({ key: 'report.json', digest, size: bytes.length });
  });
  it('ジョブ・名前・種類が宣言と違えば拒否する（別のジョブの成果物の取り違え）', async () => {
    await expect(validateSandboxArtifact(declared(), transfer({ job: 'job-2' }), 1000)).rejects.toThrow('scope mismatch');
    await expect(validateSandboxArtifact(declared(), transfer({ key: 'other.json' }), 1000)).rejects.toThrow('scope mismatch');
    await expect(validateSandboxArtifact(declared(), transfer({ mime: 'text/html' }), 1000)).rejects.toThrow('scope mismatch');
  });
  it('名前の形式違い（大文字・パス・先頭が記号）は拒否する', async () => {
    for (const key of ['Report.json', '../x', '.hidden', 'a/b']) await expect(validateSandboxArtifact(declared({ key }), transfer({ key }), 1000), key).rejects.toThrow('scope mismatch');
  });
  it('中身が書き換わっている・サイズが宣言と違う・上限を超える場合は拒否する', async () => {
    const tampered = new TextEncoder().encode('{"ok":nope}') // 同じ 11 バイトで中身だけ違う;
    await expect(validateSandboxArtifact(declared(), transfer({ bytes: tampered }), 1000)).rejects.toThrow('digest mismatch');
    await expect(validateSandboxArtifact(declared({ size: 5 }), transfer(), 1000)).rejects.toThrow('size mismatch');
    await expect(validateSandboxArtifact(declared(), transfer(), 3)).rejects.toThrow('size mismatch');
  });
});
