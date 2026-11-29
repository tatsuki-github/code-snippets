import { describe, expect, it } from 'vitest';
import { planSandboxArchive } from './sandboxArchiveExtractionManifest';

const f = (name: string, size = 1) => ({ name, kind: 'file' as const, size });
const d = (name: string) => ({ name, kind: 'directory' as const, size: 0 });
const budget = { maxFiles: 10, maxBytes: 100 };

describe('sandboxArchiveExtractionManifest', () => {
  it('安全なエントリなら、展開するファイルの一覧と合計サイズを返す（ディレクトリは含めない）', () => {
    expect(planSandboxArchive([d('src'), f('src/a.txt', 10), f('b.md', 5)], budget)).toEqual({ files: ['src/a.txt', 'b.md'], bytes: 15 });
  });
  it('シンボリックリンク・ハードリンク・特殊ファイルは拒否する', () => {
    for (const kind of ['symlink', 'hardlink', 'other'] as const)
      expect(() => planSandboxArchive([{ name: 'x', kind, size: 0 }], budget), kind).toThrow('Unsafe');
  });
  it('親ディレクトリ参照・絶対パス・空の階層・隠しファイル・長すぎる名前は拒否する', () => {
    for (const name of ['../x', 'a/../x', '/etc/passwd', 'a//b', '.env', 'a/.hidden', 'x'.repeat(81)])
      expect(() => planSandboxArchive([f(name)], budget), name).toThrow('Unsafe');
  });
  it('大文字小文字だけが違う同名（大小無視のファイルシステムで衝突）は重複として拒否する', () => {
    expect(() => planSandboxArchive([f('A.txt'), f('a.txt')], budget)).toThrow('Duplicate');
  });
  it('ファイルの下にパスを作る構成（a と a/b）は拒否する', () => {
    expect(() => planSandboxArchive([f('a'), f('a/b')], budget)).toThrow('overlaps');
    expect(() => planSandboxArchive([f('a/b'), f('a')], budget)).toThrow('overlaps');
  });
  it('件数・合計サイズの上限（ちょうどは可）と、ディレクトリのサイズ・不正な値を検査する', () => {
    expect(planSandboxArchive([f('a', 60), f('b', 40)], budget).bytes).toBe(100);
    expect(() => planSandboxArchive([f('a', 60), f('b', 41)], budget)).toThrow(RangeError);
    expect(() => planSandboxArchive(Array.from({ length: 11 }, (_, i) => f('f' + i)), budget)).toThrow(RangeError);
    expect(() => planSandboxArchive([{ name: 'dir', kind: 'directory', size: 5 }], budget)).toThrow('Unsafe');
    expect(() => planSandboxArchive([f('a', -1)], budget)).toThrow('Unsafe');
  });
});
