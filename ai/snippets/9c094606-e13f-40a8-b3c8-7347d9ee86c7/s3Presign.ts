/** S3 互換ストレージ（AWS S3 / Cloudflare R2 / MinIO）の署名付き URL を SDK なしで生成する（SigV4・クエリ署名）。ブラウザから直接アップロード/ダウンロードさせる用。 */
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(data));
}
const sha256Hex = async (s: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const SIGNING_PARAMS = new Set([
  'x-amz-algorithm', 'x-amz-credential', 'x-amz-date', 'x-amz-expires', 'x-amz-signedheaders', 'x-amz-signature', 'x-amz-security-token',
]);
/** AWS 流の URI エンコード（RFC 3986。encodeURIComponent に ! ' ( ) * の追加エンコードが必要）。 */
const uriEncode = (s: string, keepSlash = false) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`).replace(/%2F/g, keepSlash ? '/' : '%2F');

export type PresignOptions = {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  region: string; // R2 は 'auto'
  bucket: string;
  key: string;
  method?: 'GET' | 'PUT' | 'DELETE' | 'HEAD';
  expiresInSec?: number; // 最大 604800（7 日）
  /** 例: R2 は https://<accountid>.r2.cloudflarestorage.com（パススタイルになる）。省略時は AWS の仮想ホスト形式。 */
  endpoint?: string;
  now?: Date;
  /** 署名に含めるクエリ（例: response-content-disposition）。 */
  query?: Record<string, string>;
};

export async function presignUrl(o: PresignOptions): Promise<string> {
  const method = o.method ?? 'GET';
  const expires = o.expiresInSec ?? 900;
  if (!Number.isInteger(expires) || expires < 1 || expires > 604_800) throw new RangeError('expiresInSec must be 1..604800');
  if (!o.key || o.key.startsWith('/') || o.key.split('/').some((part) => part === '.' || part === '..')) {
    throw new RangeError('invalid object key');
  }
  if (Object.keys(o.query ?? {}).some((name) => SIGNING_PARAMS.has(name.toLowerCase()))) {
    throw new RangeError('cannot supply signing query parameters');
  }
  const now = o.now ?? new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, ''); // 20130524T000000Z
  const date = amzDate.slice(0, 8);
  const scope = `${date}/${o.region}/s3/aws4_request`;

  let host: string, path: string, origin: string;
  if (o.endpoint) {
    const u = new URL(o.endpoint);
    host = u.host;
    origin = u.origin;
    path = `/${uriEncode(o.bucket)}/${uriEncode(o.key, true)}`;
  } else {
    host = `${o.bucket}.s3.${o.region === 'us-east-1' ? '' : o.region + '.'}amazonaws.com`;
    origin = `https://${host}`;
    path = `/${uriEncode(o.key, true)}`;
  }
  const params: Record<string, string> = {
    ...o.query,
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${o.accessKeyId}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': 'host',
  };
  if (o.sessionToken) params['X-Amz-Security-Token'] = o.sessionToken;
  const canonicalQuery = Object.entries(params)
    .map(([name, value]) => [uriEncode(name), uriEncode(value)] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([name, value]) => `${name}=${value}`)
    .join('&');
  const canonicalRequest = [method, path, canonicalQuery, `host:${host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256Hex(canonicalRequest)].join('\n');
  let k: ArrayBuffer | Uint8Array = enc.encode(`AWS4${o.secretAccessKey}`);
  for (const part of [date, o.region, 's3', 'aws4_request']) k = await hmac(k, part);
  const signature = hex(await hmac(k, stringToSign));
  return `${origin}${path}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}
