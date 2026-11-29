import { describe, expect, it } from 'vitest';
import { buildDiscordAiReplies } from './discordAiReply';

const joined = (r: { content: string }[]) => r.map((m) => m.content).join('');

describe('discordAiReply', () => {
  it('短い返信は 1 通。メンションは一切発生させず（@everyone も無効）、埋め込みは抑制する', () => {
    expect(buildDiscordAiReplies('@everyone こんにちは')).toEqual([{ content: '@everyone こんにちは', allowed_mentions: { parse: [], replied_user: false }, flags: 4 }]);
  });
  it('上限（既定 2000 文字）を超えたら分割し、つなげると元の文章に戻る', () => {
    const text = 'a'.repeat(4500);
    const r = buildDiscordAiReplies(text);
    expect(r.map((m) => m.content.length)).toEqual([2000, 2000, 500]);
    expect(joined(r)).toBe(text);
  });
  it('後ろ半分に改行があれば、そこで区切る。前半にしか無ければ上限で切る', () => {
    const t1 = 'a'.repeat(1500) + '\n' + 'b'.repeat(1000);
    expect(buildDiscordAiReplies(t1).map((m) => m.content)).toEqual(['a'.repeat(1500) + '\n', 'b'.repeat(1000)]);
    const t2 = 'a'.repeat(100) + '\n' + 'b'.repeat(3000);
    expect(buildDiscordAiReplies(t2)[0]!.content).toHaveLength(2000);
  });
  it('絵文字（サロゲートペア）の途中では切らない', () => {
    const text = 'a'.repeat(1999) + '😀' + 'b';
    const r = buildDiscordAiReplies(text);
    expect(r.map((m) => m.content)).toEqual(['a'.repeat(1999), '😀b']);
    for (const m of r) expect(/[\uD800-\uDBFF]$/.test(m.content)).toBe(false);
  });
  it('どの通もメンション無効・上限以内。上限は指定できる', () => {
    const r = buildDiscordAiReplies('x'.repeat(25), 10);
    expect(r).toHaveLength(3);
    for (const m of r) { expect(m.content.length).toBeLessThanOrEqual(10); expect(m.allowed_mentions.parse).toEqual([]); }
  });
  it('空・空白だけ・長すぎる文章、不正な上限は拒否する', () => {
    expect(() => buildDiscordAiReplies('')).toThrow(TypeError);
    expect(() => buildDiscordAiReplies('  \n')).toThrow(TypeError);
    expect(() => buildDiscordAiReplies('x'.repeat(20_001))).toThrow(TypeError);
    expect(() => buildDiscordAiReplies('x', 1)).toThrow(TypeError);
    expect(() => buildDiscordAiReplies('x', 2001)).toThrow(TypeError);
  });
});
