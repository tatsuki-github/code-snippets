import { describe, expect, it } from 'vitest';
import { replayChatSse } from './chatSseReplay';

const stream = (wire: string, split = 7) => {
  const bytes = new TextEncoder().encode(wire);
  return new ReadableStream<Uint8Array>({ start(c) { for (let i = 0; i < bytes.length; i += split) c.enqueue(bytes.subarray(i, i + split)); c.close(); } });
};
const delta = (id: number, text: string) => `id: ${id}\nevent: delta\ndata: ${JSON.stringify({ text })}\n\n`;
const done = (id: number) => `id: ${id}\nevent: done\ndata: {}\n\n`;

describe('replayChatSse（途切れたチャット応答を、続きから受け取り直す）', () => {
  it('最初から: 断片をつないだ本文・最後の連番・完了を返す（バイトの途中で区切られても読める）', async () => {
    const r = await replayChatSse(stream(delta(1, 'こん') + delta(2, 'にちは') + done(3)), 0);
    expect(r).toEqual({ cursor: 3, text: 'こんにちは', complete: true });
  });
  it('続きから: checkpoint 以前の連番は読み飛ばし、続きの断片だけを返す', async () => {
    const r = await replayChatSse(stream(delta(1, 'A') + delta(2, 'B') + delta(3, 'C') + done(4)), 2);
    expect(r).toEqual({ cursor: 4, text: 'C', complete: true });
  });
  it('完了前に切れたら complete: false で、受け取った所までのカーソルを返す（次はそこから再接続）', async () => {
    const r = await replayChatSse(stream(delta(1, 'A') + delta(2, 'B')), 0);
    expect(r).toEqual({ cursor: 2, text: 'AB', complete: false });
  });
  it('イベントの途中（空行で終わっていない）で切れた断片は採用しない', async () => {
    const r = await replayChatSse(stream(delta(1, 'A') + 'id: 2\nevent: delta\ndata: {"text":"B"}\n'), 0);
    expect(r).toEqual({ cursor: 1, text: 'A', complete: false });
  });
  it('delta・done 以外のイベント（ping など）は無視する。error イベントは例外', async () => {
    const r = await replayChatSse(stream(': keepalive\n\n' + 'event: ping\ndata: x\n\n' + delta(1, 'A') + done(2)), 0);
    expect(r).toMatchObject({ cursor: 2, text: 'A', complete: true });
    await expect(replayChatSse(stream('event: error\ndata: {}\n\n'), 0)).rejects.toThrow('error');
  });
  it('連番の欠け・重複・完了後のイベントは SyntaxError（黙って欠けた本文を返さない）', async () => {
    await expect(replayChatSse(stream(delta(1, 'A') + delta(3, 'C')), 0)).rejects.toThrow(SyntaxError); // 2 が欠けた
    await expect(replayChatSse(stream(delta(2, 'B')), 0)).rejects.toThrow(SyntaxError); // 続きの先頭が飛んでいる
    await expect(replayChatSse(stream(delta(1, 'A') + done(2) + delta(3, 'X')), 0)).rejects.toThrow(SyntaxError);
  });
  it('不正な ID・不正な本文は SyntaxError。checkpoint が不正なら RangeError', async () => {
    await expect(replayChatSse(stream('event: delta\ndata: {"text":"A"}\n\n'), 0)).rejects.toThrow(SyntaxError); // id なし
    await expect(replayChatSse(stream('id: 0\nevent: delta\ndata: {"text":"A"}\n\n'), 0)).rejects.toThrow(SyntaxError);
    await expect(replayChatSse(stream('id: 1\nevent: delta\ndata: {"text":1}\n\n'), 0)).rejects.toThrow(SyntaxError);
    await expect(replayChatSse(stream('id: 1\nevent: delta\ndata: null\n\n'), 0)).rejects.toThrow(SyntaxError);
    await expect(replayChatSse(stream(''), -1)).rejects.toThrow(RangeError);
    await expect(replayChatSse(stream(''), 1.5)).rejects.toThrow(RangeError);
  });
  it('断片の数・文字数の上限を超えたら RangeError', async () => {
    const many = Array.from({ length: 2049 }, (_, i) => delta(i + 1, 'x')).join('');
    await expect(replayChatSse(stream(many, 4096), 0)).rejects.toThrow(RangeError);
    const big = Array.from({ length: 11 }, (_, i) => delta(i + 1, 'y'.repeat(10_000))).join('');
    await expect(replayChatSse(stream(big, 4096), 0)).rejects.toThrow(RangeError);
  });
});
