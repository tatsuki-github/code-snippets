import { describe, expect, it } from 'vitest';
import { inspectWavPcm } from './wavPcmLayout';

const u16 = (n: number) => [n & 255, n >> 8];
const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
type Fmt = { channels?: number; rate?: number; bits?: number; align?: number; byteRate?: number; tag?: number };
const fmtChunk = (f: Fmt = {}) => {
  const channels = f.channels ?? 1, rate = f.rate ?? 8000, bits = f.bits ?? 16;
  const align = f.align ?? (channels * bits) / 8;
  return [...ascii('fmt '), ...u32(16), ...u16(f.tag ?? 1), ...u16(channels), ...u32(rate), ...u32(f.byteRate ?? rate * align), ...u16(align), ...u16(bits)];
};
const dataChunk = (n: number) => [...ascii('data'), ...u32(n), ...Array(n).fill(0), ...(n % 2 ? [0] : [])];
const wav = (...chunks: number[][]) => {
  const body = chunks.flat();
  return Uint8Array.from([...ascii('RIFF'), ...u32(4 + body.length), ...ascii('WAVE'), ...body]);
};

describe('inspectWavPcm', () => {
  it('16 ビット・モノラル・8kHz・4 バイト = 2 フレーム。データの位置も返す', () => {
    const r = inspectWavPcm(wav(fmtChunk(), dataChunk(4)));
    expect(r).toEqual({ channels: 1, rate: 8000, bits: 16, align: 2, offset: 44, bytes: 4, frames: 2 });
  });
  it('ステレオ 24 ビット 48kHz: align 6、12 バイト = 2 フレーム', () => {
    const r = inspectWavPcm(wav(fmtChunk({ channels: 2, rate: 48000, bits: 24 }), dataChunk(12)));
    expect(r).toMatchObject({ channels: 2, rate: 48000, bits: 24, align: 6, frames: 2 });
  });
  it('data の前に LIST などの別のチャンクがあっても読める（奇数サイズは 1 バイトのパディング）', () => {
    const list = [...ascii('LIST'), ...u32(3), 1, 2, 3, 0];
    const r = inspectWavPcm(wav(fmtChunk(), list, dataChunk(4)));
    expect(r.offset).toBe(12 + 24 + 12 + 8);
    expect(r.frames).toBe(2);
  });
  it('RIFF・WAVE の印や全体サイズが違えば SyntaxError', () => {
    const ok = wav(fmtChunk(), dataChunk(4));
    expect(() => inspectWavPcm(Uint8Array.from([...ascii('RIFX'), ...ok.slice(4)]))).toThrow(SyntaxError);
    const bad = Uint8Array.from(ok); bad[4] += 1;
    expect(() => inspectWavPcm(bad)).toThrow(SyntaxError);
    expect(() => inspectWavPcm(new Uint8Array(5))).toThrow(SyntaxError);
  });
  it('PCM でない形式・ビット数・align・byteRate の不整合は SyntaxError', () => {
    expect(() => inspectWavPcm(wav(fmtChunk({ tag: 3 }), dataChunk(4)))).toThrow(SyntaxError); // 浮動小数点
    expect(() => inspectWavPcm(wav(fmtChunk({ bits: 12 }), dataChunk(4)))).toThrow(SyntaxError);
    expect(() => inspectWavPcm(wav(fmtChunk({ align: 3 }), dataChunk(4)))).toThrow(SyntaxError);
    expect(() => inspectWavPcm(wav(fmtChunk({ byteRate: 1 }), dataChunk(4)))).toThrow(SyntaxError);
    expect(() => inspectWavPcm(wav(fmtChunk({ channels: 0 }), dataChunk(4)))).toThrow(SyntaxError);
  });
  it('fmt の前の data・fmt が 2 つ・data がない・データが align の倍数でない・途中で切れたチャンクは SyntaxError', () => {
    expect(() => inspectWavPcm(wav(dataChunk(4), fmtChunk()))).toThrow(SyntaxError);
    expect(() => inspectWavPcm(wav(fmtChunk(), fmtChunk(), dataChunk(4)))).toThrow(SyntaxError);
    expect(() => inspectWavPcm(wav(fmtChunk()))).toThrow(SyntaxError);
    expect(() => inspectWavPcm(wav(fmtChunk(), dataChunk(3)))).toThrow(SyntaxError);
    const cut = wav(fmtChunk(), [...ascii('data'), ...u32(100), 1, 2]);
    expect(() => inspectWavPcm(cut)).toThrow(SyntaxError);
  });
});
