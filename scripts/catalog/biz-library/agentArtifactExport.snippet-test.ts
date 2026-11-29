import { describe, expect, it } from 'vitest';
import { selectAgentArtifactExport } from './agentArtifactExport';

const sha = 'a'.repeat(64);
const a = (path: string, bytes = 10, mime = 'text/csv') => ({ path, bytes, mime, sha256: sha });
const types = new Set(['text/csv', 'application/pdf']);

describe('agentArtifactExport', () => {
  it('接頭辞の下にあり、許可された種類の成果物だけを書き出し対象にする', () => {
    const r = selectAgentArtifactExport([a('out/a.csv'), a('out/sub/b.csv', 5)], 'out', 100, types);
    expect(r.map((x) => x.path)).toEqual(['out/a.csv', 'out/sub/b.csv']);
  });
  it('余分な項目は落とし、元の配列は変えない', () => {
    const src = [{ ...a('out/a.csv'), secret: 'x' }];
    expect(Object.keys(selectAgentArtifactExport(src, 'out', 100, types)[0]!).sort()).toEqual(['bytes', 'mime', 'path', 'sha256']);
  });
  it('合計サイズの上限ちょうどまでは通し、超えたら拒否する', () => {
    expect(selectAgentArtifactExport([a('out/a', 60), a('out/b', 40)], 'out', 100, types)).toHaveLength(2);
    expect(() => selectAgentArtifactExport([a('out/a', 60), a('out/b', 41)], 'out', 100, types)).toThrow(RangeError);
  });
  it('接頭辞の外・親ディレクトリ参照・絶対パス・重複・種類違い・不正なハッシュは拒否する', () => {
    for (const bad of [a('other/a.csv'), a('outside/a.csv'), a('out/../etc/x'), a('/out/a.csv'), a('out/a.csv', 1, 'text/html'), { ...a('out/a.csv'), sha256: 'zz' }])
      expect(() => selectAgentArtifactExport([bad], 'out', 100, types), bad.path).toThrow(TypeError);
    expect(() => selectAgentArtifactExport([a('out/a.csv'), a('out/a.csv')], 'out', 100, types)).toThrow(TypeError);
    expect(() => selectAgentArtifactExport([], '../out', 100, types)).toThrow(TypeError);
  });
});
