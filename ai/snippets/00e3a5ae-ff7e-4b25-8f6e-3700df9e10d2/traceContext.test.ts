import { describe, expect, it } from 'vitest';
import { parseTraceparent, startTraceSpan } from './traceContext';

const TRACE = '0af7651916cd43dd8448eb211c80319c';
const PARENT = 'b7ad6b7169203331';
const header = (flags = '01') => `00-${TRACE}-${PARENT}-${flags}`;

describe('traceContext', () => {
  it('W3C traceparent（version 00）を読み、sampled フラグを取り出す', () => {
    expect(parseTraceparent(header('01'))).toEqual({ traceId: TRACE, parentSpanId: PARENT, sampled: true });
    expect(parseTraceparent(header('00'))?.sampled).toBe(false);
    expect(parseTraceparent(header('03'))?.sampled).toBe(true);
  });
  it('ゼロの ID・未対応バージョン・大文字・余分な部分・空は無視する', () => {
    for (const bad of [`00-${'0'.repeat(32)}-${PARENT}-01`, `00-${TRACE}-${'0'.repeat(16)}-01`, `01-${TRACE}-${PARENT}-01`, header().toUpperCase(), header() + '-x', '', 'garbage'])
      expect(parseTraceparent(bad), bad).toBeNull();
    expect(parseTraceparent(null)).toBeNull();
    expect(parseTraceparent(undefined)).toBeNull();
  });
  it('信頼する場合は親の trace を引き継ぎ、新しい span ID を作る', () => {
    const r = startTraceSpan(header(), { trustIncoming: true, random: (n) => new Uint8Array(n).fill(0xab) });
    expect(r).toEqual({ traceId: TRACE, spanId: 'ab'.repeat(8), parentSpanId: PARENT, sampled: true, traceparent: `00-${TRACE}-${'ab'.repeat(8)}-01` });
  });
  it('信頼しない場合は外部の trace を引き継がず、新しく始める（sampleNew で記録対象にできる）', () => {
    const fill = (n: number) => new Uint8Array(n).fill(0xcd);
    const a = startTraceSpan(header(), { trustIncoming: false, random: fill });
    expect(a).toMatchObject({ traceId: 'cd'.repeat(16), parentSpanId: null, sampled: false });
    expect(a.traceparent.endsWith('-00')).toBe(true);
    expect(startTraceSpan(null, { trustIncoming: true, sampleNew: true, random: fill }).traceparent.endsWith('-01')).toBe(true);
  });
  it('span ID が親と同じ・ゼロになる乱数は引き直す。何度やってもゼロなら例外', () => {
    let call = 0;
    const parentBytes = Uint8Array.from([0xb7, 0xad, 0x6b, 0x71, 0x69, 0x20, 0x33, 0x31]);
    const r = startTraceSpan(header(), { trustIncoming: true, random: (n) => (call++ === 0 ? parentBytes : new Uint8Array(n).fill(1)) });
    expect(r.spanId).toBe('01'.repeat(8));
    expect(() => startTraceSpan(null, { trustIncoming: false, random: (n) => new Uint8Array(n) })).toThrow('nonzero');
  });
  it('乱数の長さが違えば拒否する。既定の乱数で 32・16 桁の 16 進数を作る', () => {
    expect(() => startTraceSpan(null, { trustIncoming: false, random: () => new Uint8Array(3) })).toThrow(TypeError);
    expect(startTraceSpan(null, { trustIncoming: false }).traceparent).toMatch(/^00-[a-f0-9]{32}-[a-f0-9]{16}-00$/);
  });
});
