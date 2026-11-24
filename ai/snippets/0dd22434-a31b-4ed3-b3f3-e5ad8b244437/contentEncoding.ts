/**
 * 応答の圧縮（Accept-Encoding の交渉と gzip / deflate / br での圧縮）
 *
 * - Accept-Encoding の q 値（"gzip;q=0.8, br, *;q=0"）を RFC 9110 どおりに読み、サーバーが使える方式から最も好まれるものを選ぶ。
 *   q=0 は「使わないで」、identity;q=0 と * ;q=0 は「無圧縮も不可」（その場合は 406 を返すべき）
 * - 圧縮しない条件: 小さい本文（minBytes 未満）・画像や ZIP など圧縮済みの形式・Content-Encoding が付いている・HEAD / 204 / 304・
 *   Cache-Control: no-transform。Range 付きのリクエストにも圧縮しない（バイト位置がずれるため）
 * - 圧縮するときは Content-Length を外し、Vary: Accept-Encoding を足す（CDN が別の利用者へ違う形式を返さないように）
 * - 圧縮は Web 標準の CompressionStream（gzip / deflate）。br は Node.js の zlib を使うなら compressors で渡す
 */

export type Encoding = 'br' | 'gzip' | 'deflate' | 'identity';

/** Accept-Encoding を解釈して、使える方式のうち最も好まれるものを返す。無圧縮も不可なら null */
export function negotiateEncoding(header: string | null, supported: Encoding[] = ['br', 'gzip', 'deflate']): Encoding | null {
  if (header === null || header.trim() === '') return 'identity';
  const prefs = new Map<string, number>();
  for (const part of header.split(',')) {
    const [rawName, ...params] = part.trim().split(';');
    const name = rawName!.trim().toLowerCase();
    if (!name) continue;
    let q = 1;
    for (const p of params) {
      const m = /^\s*q\s*=\s*([01](?:\.\d{0,3})?)\s*$/i.exec(p);
      if (m) q = Math.min(1, Number(m[1]));
    }
    prefs.set(name === 'x-gzip' ? 'gzip' : name, q);
  }
  const star = prefs.get('*');
  const qOf = (enc: Encoding) => prefs.get(enc) ?? (star !== undefined ? star : enc === 'identity' ? 1 : 0);
  let best: Encoding | null = null;
  let bestQ = 0;
  // 同じ q なら supported の順（サーバーの好み）を優先
  for (const enc of supported) {
    const q = qOf(enc);
    if (q > bestQ) [best, bestQ] = [enc, q];
  }
  // identity は明示（または *）されたときだけ q を比べる。書かれていなければ、使える圧縮方式が無いときの最後の手段
  const explicitIdentity = prefs.has('identity') ? prefs.get('identity')! : star;
  if (best) return explicitIdentity !== undefined && explicitIdentity > bestQ ? 'identity' : best;
  return explicitIdentity === 0 ? null : 'identity';
}

const INCOMPRESSIBLE = /^(image\/(?!svg\+xml)|video\/|audio\/|font\/woff2?|application\/(zip|gzip|x-gzip|x-7z|x-rar|pdf|octet-stream|wasm))/i;

export interface CompressOptions {
  minBytes?: number;
  supported?: Encoding[];
  /** 'br' などを追加する: 入力の ReadableStream を圧縮した ReadableStream にする関数 */
  compressors?: Partial<Record<Encoding, (body: ReadableStream<Uint8Array>) => ReadableStream<Uint8Array>>>;
}

const appendVary = (headers: Headers) => {
  const vary = headers.get('vary');
  if (!vary) headers.set('vary', 'Accept-Encoding');
  else if (!/(^|,)\s*(accept-encoding|\*)\s*(,|$)/i.test(vary)) headers.set('vary', `${vary}, Accept-Encoding`);
};

/** 応答を必要に応じて圧縮する。圧縮しない場合も、圧縮の可能性がある形式なら Vary を付ける */
export function compressResponse(req: Request, res: Response, { minBytes = 1024, supported, compressors = {} }: CompressOptions = {}): Response {
  const usable = (supported ?? (['br', 'gzip', 'deflate'] as Encoding[])).filter((e) => e === 'gzip' || e === 'deflate' || !!compressors[e]);
  const type = res.headers.get('content-type') ?? '';
  const length = res.headers.get('content-length');
  const skip =
    !res.body || req.method === 'HEAD' || res.status === 204 || res.status === 304 || res.status === 206 ||
    res.headers.has('content-encoding') || /no-transform/i.test(res.headers.get('cache-control') ?? '') ||
    req.headers.has('range') || INCOMPRESSIBLE.test(type) || (length !== null && Number(length) < minBytes);
  if (skip) return res;
  const headers = new Headers(res.headers);
  appendVary(headers);
  const enc = negotiateEncoding(req.headers.get('accept-encoding'), usable);
  if (!enc || enc === 'identity') return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  const body = compressors[enc] ? compressors[enc]!(res.body!) : res.body!.pipeThrough(new CompressionStream(enc as 'gzip' | 'deflate'));
  headers.set('content-encoding', enc);
  headers.delete('content-length');
  // 強い ETag は圧縮で中身が変わるので弱い ETag にする
  const etag = headers.get('etag');
  if (etag && !etag.startsWith('W/')) headers.set('etag', `W/${etag}`);
  return new Response(body, { status: res.status, statusText: res.statusText, headers });
}
