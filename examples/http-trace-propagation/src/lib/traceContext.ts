export type TraceParent = { traceId: string; parentSpanId: string; sampled: boolean };
export type TraceSpan = { traceId: string; spanId: string; parentSpanId: string | null; sampled: boolean; traceparent: string };

/** W3C Trace Context 1 の version 00 を読む。未対応バージョン・ゼロ ID・複数値は無視する。 */
export function parseTraceparent(header: string | null | undefined): TraceParent | null {
  const match = typeof header === 'string' ? /^00-([a-f0-9]{32})-([a-f0-9]{16})-([a-f0-9]{2})$/.exec(header) : null;
  if (!match || /^0+$/.test(match[1]) || /^0+$/.test(match[2])) return null;
  return { traceId: match[1], parentSpanId: match[2], sampled: (Number.parseInt(match[3], 16) & 1) === 1 };
}

/** 信頼境界の内側だけ親を引き継ぎ、次の HTTP リクエスト用の traceparent を作る。 */
export function startTraceSpan(header: string | null | undefined, o: {
  trustIncoming: boolean; sampleNew?: boolean; random?: (length: number) => Uint8Array;
}): TraceSpan {
  const parent = o.trustIncoming === true ? parseTraceparent(header) : null;
  const random = o.random ?? ((length: number) => crypto.getRandomValues(new Uint8Array(length)));
  const id = (length: number, exclude?: string): string => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const bytes = random(length);
      if (!(bytes instanceof Uint8Array) || bytes.length !== length) throw new TypeError('invalid trace random bytes');
      const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
      if (!/^0+$/.test(hex) && hex !== exclude) return hex;
    }
    throw new Error('could not generate a nonzero trace ID');
  };
  const traceId = parent?.traceId ?? id(16);
  const spanId = id(8, parent?.parentSpanId);
  const sampled = parent?.sampled ?? (o.sampleNew === true);
  return { traceId, spanId, parentSpanId: parent?.parentSpanId ?? null, sampled, traceparent: `00-${traceId}-${spanId}-${sampled ? '01' : '00'}` };
}
