export type HttpByteRangePlan = {
  status: 200 | 206 | 416;
  headers: Record<string, string>;
  /** 開始位置を含み、終了位置を含まない。 */
  start: number;
  endExclusive: number;
  sendBody: boolean;
};

const entityTag = /^(?:W\/)?"[\x21\x23-\x7e\x80-\xff]*"$/;

/** 選択済みの表現に対し、単一 bytes Range と強い ETag の If-Range を処理する。 */
export function planHttpByteRange({
  length, method, range, ifRange, etag,
}: {
  length: number;
  method: 'GET' | 'HEAD';
  range?: string | null;
  ifRange?: string | null;
  etag?: string;
}): HttpByteRangePlan {
  if (!Number.isSafeInteger(length) || length < 0) throw new RangeError('Invalid representation length');
  if (etag !== undefined && !entityTag.test(etag)) throw new TypeError('Invalid ETag');
  const headers: Record<string, string> = { 'accept-ranges': 'bytes', 'content-length': String(length) };
  if (etag !== undefined) headers.etag = etag;

  const full: HttpByteRangePlan = { status: 200, headers, start: 0, endExclusive: length, sendBody: method === 'GET' };
  if (method === 'HEAD' || length === 0 || !range || range.length > 256 ||
      (ifRange != null && (etag === undefined || etag.startsWith('W/') || ifRange.trim() !== etag))) {
    return full;
  }

  const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if (!match || (!match[1] && !match[2])) return full;
  const size = BigInt(length);
  const first = match[1] ? BigInt(match[1]) : null;
  const lastOrSuffix = match[2] ? BigInt(match[2]) : null;
  if (first !== null && lastOrSuffix !== null && lastOrSuffix < first) return full;

  const start = first ?? (lastOrSuffix !== null && lastOrSuffix < size ? size - lastOrSuffix : 0n);
  if (start >= size) {
    return {
      status: 416, start: 0, endExclusive: 0, sendBody: false,
      headers: { ...headers, 'content-length': '0', 'content-range': `bytes */${length}` },
    };
  }

  const endExclusive = first !== null && lastOrSuffix !== null && lastOrSuffix < size ? lastOrSuffix + 1n : size;
  return {
    status: 206, start: Number(start), endExclusive: Number(endExclusive), sendBody: true,
    headers: { ...headers, 'content-length': String(endExclusive - start), 'content-range': `bytes ${start}-${endExclusive - 1n}/${length}` },
  };
}
