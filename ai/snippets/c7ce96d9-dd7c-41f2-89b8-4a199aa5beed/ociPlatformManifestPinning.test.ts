import { describe, expect, it } from 'vitest';
import { chooseOciManifest } from './ociPlatformManifestPinning';

const d = (c: string) => 'sha256:' + c.repeat(64);
const OCI = 'application/vnd.oci.image.manifest.v1+json';
const entry = (digest: string, os: string, architecture: string, variant?: string, mediaType = OCI) => ({ digest, mediaType, platform: { os, architecture, ...(variant ? { variant } : {}) } });
const index = { manifests: [entry(d('a'), 'linux', 'amd64'), entry(d('b'), 'linux', 'arm64', 'v8'), entry(d('c'), 'linux', 'arm', 'v7')] };

describe('ociPlatformManifestPinning', () => {
  it('OS・アーキテクチャ（・バリアント）が一致するマニフェストのダイジェストを返す', () => {
    expect(chooseOciManifest(index, { os: 'linux', architecture: 'amd64' })).toBe(d('a'));
    expect(chooseOciManifest(index, { os: 'linux', architecture: 'arm64', variant: 'v8' })).toBe(d('b'));
  });
  it('バリアントは省略と明示を区別する（arm64 を指定してバリアント v8 の項目は選ばない）', () => {
    expect(() => chooseOciManifest(index, { os: 'linux', architecture: 'arm64' })).toThrow('No unique');
    expect(() => chooseOciManifest(index, { os: 'linux', architecture: 'arm', variant: 'v6' })).toThrow('No unique');
  });
  it('該当なし・複数該当は拒否する（曖昧なまま選ばない）', () => {
    expect(() => chooseOciManifest(index, { os: 'windows', architecture: 'amd64' })).toThrow('No unique');
    const dup = { manifests: [entry(d('a'), 'linux', 'amd64'), entry(d('b'), 'linux', 'amd64')] };
    expect(() => chooseOciManifest(dup, { os: 'linux', architecture: 'amd64' })).toThrow('No unique');
  });
  it('イメージ以外（署名・SBOM などの証明書類）の項目は対象にしない。Docker 形式は受け付ける', () => {
    const idx = { manifests: [entry(d('a'), 'unknown', 'unknown', undefined, 'application/vnd.oci.image.manifest.v1+json'), { digest: d('s'), mediaType: 'application/vnd.in-toto+json', platform: { os: 'linux', architecture: 'amd64' } }, entry(d('d'), 'linux', 'amd64', undefined, 'application/vnd.docker.distribution.manifest.v2+json')] };
    expect(chooseOciManifest(idx, { os: 'linux', architecture: 'amd64' })).toBe(d('d'));
  });
  it('ダイジェストの形式が不正な項目・不正な要求は拒否する', () => {
    expect(() => chooseOciManifest({ manifests: [entry('sha256:xyz', 'linux', 'amd64')] }, { os: 'linux', architecture: 'amd64' })).toThrow('No unique');
    expect(() => chooseOciManifest(index, { os: '', architecture: 'amd64' })).toThrow(TypeError);
  });
});
