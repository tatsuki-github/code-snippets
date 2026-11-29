import { describe, expect, it } from 'vitest';
import { dicomUidFromUuid, normalizeDicomUid } from './dicomUid';

describe('dicomUid', () => {
  it('正しい UID はそのまま返し、末尾の NUL パディング（偶数長）を外す', () => {
    expect(normalizeDicomUid('1.2.840.10008.1.2')).toBe('1.2.840.10008.1.2');
    expect(normalizeDicomUid('1.2.3.4\0')).toBe('1.2.3.4');
  });
  it('パディングで偶数長になっていない NUL・64 文字超・空は拒否する', () => {
    expect(() => normalizeDicomUid('1.2.34\0')).toThrow(SyntaxError);
    expect(() => normalizeDicomUid('1.' + '2'.repeat(63))).toThrow(SyntaxError);
    expect(() => normalizeDicomUid('')).toThrow(SyntaxError);
  });
  it('先頭ゼロの成分・単独の数字・数字以外・空の成分は拒否する', () => {
    for (const bad of ['1.02.3', '1', '1.2.a', '1..2', '1.2.', '.1.2', '1.2 3']) expect(() => normalizeDicomUid(bad), bad).toThrow(SyntaxError);
    expect(normalizeDicomUid('1.0.3')).toBe('1.0.3');
  });
  it('ルートは 0・1・2 のみ。0・1 の次の成分は 0〜39 まで', () => {
    expect(normalizeDicomUid('1.39.5')).toBe('1.39.5');
    expect(() => normalizeDicomUid('1.40.5')).toThrow(SyntaxError);
    expect(() => normalizeDicomUid('3.1.2')).toThrow(SyntaxError);
    expect(normalizeDicomUid('2.999.5')).toBe('2.999.5');
  });
  it('UUID から 2.25 の UID を作る（128 ビットを 10 進数に）', () => {
    expect(dicomUidFromUuid('00000000-0000-0000-0000-000000000000')).toBe('2.25.0');
    expect(dicomUidFromUuid('ffffffff-ffff-ffff-ffff-ffffffffffff')).toBe('2.25.340282366920938463463374607431768211455');
    expect(normalizeDicomUid(dicomUidFromUuid('123e4567-e89b-12d3-a456-426614174000'))).toMatch(/^2\.25\.\d+$/);
    expect(() => dicomUidFromUuid('not-a-uuid')).toThrow(SyntaxError);
  });
});
