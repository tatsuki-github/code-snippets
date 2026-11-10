import { planHttpByteRange } from './httpByteRange';

export function serveBytes(request: Request, bytes: Uint8Array<ArrayBuffer>, etag: string) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  const { status, headers, start, endExclusive, sendBody } = planHttpByteRange({
    length: bytes.byteLength,
    method: request.method,
    range: request.headers.get('range'),
    ifRange: request.headers.get('if-range'),
    etag,
  });
  return new Response(sendBody ? bytes.subarray(start, endExclusive) : null, { status, headers });
}
