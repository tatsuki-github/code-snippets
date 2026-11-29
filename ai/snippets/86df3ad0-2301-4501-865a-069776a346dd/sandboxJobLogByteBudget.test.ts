import { describe, expect, it } from 'vitest';
import { capSandboxLogs } from './sandboxJobLogByteBudget';

const enc = (s: string) => new TextEncoder().encode(s);

describe('sandboxJobLogByteBudget', () => {
  it('上限内なら、標準出力と標準エラーを別々にそのまま返す', () => {
    const r = capSandboxLogs([{ stream: 'stdout', bytes: enc('out1 ') }, { stream: 'stderr', bytes: enc('err') }, { stream: 'stdout', bytes: enc('out2') }], 100);
    expect(r).toEqual({ stdout: { text: 'out1 out2', truncated: false }, stderr: { text: 'err', truncated: false } });
  });
  it('各ストリームごとに上限で切り、切ったことを示す（片方の溢れでもう片方を潰さない）', () => {
    const r = capSandboxLogs([{ stream: 'stdout', bytes: enc('abcdefghij') }, { stream: 'stderr', bytes: enc('xy') }], 4);
    expect(r).toEqual({ stdout: { text: 'abcd', truncated: true }, stderr: { text: 'xy', truncated: false } });
  });
  it('複数のチャンクをまたいで上限を数える', () => {
    const r = capSandboxLogs([{ stream: 'stdout', bytes: enc('abc') }, { stream: 'stdout', bytes: enc('def') }], 4);
    expect(r.stdout).toEqual({ text: 'abcd', truncated: true });
  });
  it('マルチバイト文字の途中で切れても例外を出さず、チャンクをまたぐ文字は正しく復元する', () => {
    const bytes = enc('あい'); // 6 バイト
    const split = capSandboxLogs([{ stream: 'stdout', bytes: bytes.subarray(0, 2) }, { stream: 'stdout', bytes: bytes.subarray(2) }], 100);
    expect(split.stdout.text).toBe('あい');
    const cut = capSandboxLogs([{ stream: 'stdout', bytes }], 4);
    expect(cut.stdout.truncated).toBe(true);
    expect(cut.stdout.text.startsWith('あ')).toBe(true);
  });
  it('不正な上限・ストリーム名は拒否する', () => {
    expect(() => capSandboxLogs([], 0)).toThrow(RangeError);
    expect(() => capSandboxLogs([], 1024 * 1024 + 1)).toThrow(RangeError);
    expect(() => capSandboxLogs([{ stream: 'stdin' as never, bytes: enc('x') }], 10)).toThrow('Invalid sandbox log stream');
  });
});
