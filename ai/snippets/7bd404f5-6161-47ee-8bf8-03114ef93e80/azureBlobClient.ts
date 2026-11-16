/**
 * Azure Blob Storage クライアント。接続文字列（DefaultEndpointsProtocol=…;AccountName=…;AccountKey=…）だけで動く。
 * 公式 SDK なし・依存なし（fetch と crypto.subtle のみ）。Shared Key 認証を自前で署名する。Azurite（UseDevelopmentStorage=true）にも対応。
 * 提供: 接続文字列の解析・コンテナ作成（なければ）・アップロード・ダウンロード・存在確認/プロパティ・削除・一覧（ページング）・
 * 期限つき SAS URL の発行（ブラウザから直接アップロード/ダウンロードさせる）・429/503 の再試行。
 */
export interface BlobConnection { account: string; key: string; endpoint: string }

const AZURITE_KEY = 'Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==';

/** 接続文字列を解析する。UseDevelopmentStorage=true は Azurite の既定（http://127.0.0.1:10000/devstoreaccount1）。 */
export function parseBlobConnectionString(cs: string): BlobConnection {
  const map = new Map<string, string>();
  for (const part of cs.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) map.set(part.slice(0, i).trim().toLowerCase(), part.slice(i + 1).trim());
  }
  if (map.get('usedevelopmentstorage')?.toLowerCase() === 'true') {
    return { account: 'devstoreaccount1', key: AZURITE_KEY, endpoint: map.get('blobendpoint')?.replace(/\/+$/, '') ?? 'http://127.0.0.1:10000/devstoreaccount1' };
  }
  const account = map.get('accountname'), key = map.get('accountkey');
  if (!account || !key) throw new Error('接続文字列に AccountName と AccountKey が必要です（SAS 接続文字列は未対応）');
  const explicit = map.get('blobendpoint');
  const protocol = map.get('defaultendpointsprotocol') ?? 'https';
  const suffix = map.get('endpointsuffix') ?? 'core.windows.net';
  return { account, key, endpoint: (explicit ?? `${protocol}://${account}.blob.${suffix}`).replace(/\/+$/, '') };
}

export class BlobError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); this.name = 'BlobError'; }
}

export interface BlobOptions {
  /** 環境変数から渡し、ログ・リポジトリへ入れない。 */
  connectionString: string;
  fetch?: typeof fetch;
  now?: () => Date;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}
export interface BlobProperties { name: string; size: number; contentType: string; etag: string; lastModified: string; metadata: Record<string, string> }
export interface UploadOptions { contentType?: string; metadata?: Record<string, string>; /** 既存を上書きしない（If-None-Match: *）。既にあれば BlobError 409/412。 */ overwrite?: boolean; cacheControl?: string }
export interface SasOptions {
  /** r=読み取り a=追加 c=作成 w=書き込み d=削除 l=一覧（コンテナのみ）。この順で指定（例: 'cw'）。 */
  permissions: string;
  /** 有効秒数（既定 900・上限 7 日）。短くする。 */
  expiresInSec?: number;
  /** ダウンロード時の Content-Disposition / Content-Type を上書きする。 */
  contentDisposition?: string; contentType?: string;
  /** 'https'（既定）。Azurite などの http では 'https,http'。 */
  protocol?: 'https' | 'https,http';
}

const enc = new TextEncoder();
const b64decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64encode = (b: ArrayBuffer) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };
async function hmac(key: string, text: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', b64decode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64encode(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}

export function assertContainerName(name: string): string {
  if (!/^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){2,62}$/.test(name)) throw new RangeError(`コンテナ名は 3〜63 文字の小文字・数字・ハイフン（先頭と末尾は英数字・連続ハイフン不可）: ${name}`);
  return name;
}
export function assertBlobName(name: string): string {
  // eslint-disable-next-line no-control-regex
  if (!name || name.length > 1024 || /[\u0000-\u001f\u007f\\]/.test(name) || name.startsWith('/') || name.split('/').some((p) => p === '.' || p === '..')) {
    throw new RangeError(`blob 名が不正です（空・1024 文字超・制御文字・バックスラッシュ・先頭の / ・. や .. の区間は不可）: ${name}`);
  }
  return name;
}
const encodePath = (container: string, blob?: string) => '/' + [container, ...(blob === undefined ? [] : blob.split('/'))].map(encodeURIComponent).join('/');
const metaHeaders = (m: Record<string, string> = {}) => {
  const h: Record<string, string> = {};
  for (const [k, v] of Object.entries(m)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) throw new RangeError(`メタデータのキーは英数字と _ のみ（先頭は数字不可）: ${k}`);
    // eslint-disable-next-line no-control-regex
    if (/[^ -~]/.test(v)) throw new RangeError(`メタデータの値は ASCII のみ（日本語などは encodeURIComponent してから渡す）: ${k}`);
    h[`x-ms-meta-${k.toLowerCase()}`] = v;
  }
  return h;
};
const xmlUnescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');
const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

export class BlobClient {
  readonly conn: BlobConnection;
  private readonly f: typeof fetch;
  constructor(private readonly o: BlobOptions) {
    this.conn = parseBlobConnectionString(o.connectionString);
    this.f = o.fetch ?? fetch;
  }
  private now() { return this.o.now?.() ?? new Date(); }

  /** Shared Key の署名つきで呼び出す（429/503 は再試行）。 */
  private async request(method: string, pathname: string, query: Record<string, string> = {}, o: { body?: Uint8Array; headers?: Record<string, string>; ok?: number[] } = {}): Promise<Response> {
    const max = this.o.maxRetries ?? 3;
    for (let attempt = 0; ; attempt++) {
      const url = new URL(this.conn.endpoint + pathname);
      for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
      const h: Record<string, string> = { 'x-ms-date': this.now().toUTCString(), 'x-ms-version': '2021-08-06', ...o.headers };
      const lc = (n: string) => Object.entries(h).find(([k]) => k.toLowerCase() === n)?.[1] ?? '';
      const len = o.body && o.body.byteLength > 0 ? String(o.body.byteLength) : '';
      const canonHeaders = Object.entries(h).filter(([k]) => k.toLowerCase().startsWith('x-ms-')).map(([k, v]) => [k.toLowerCase(), v.trim()] as const).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => `${k}:${v}\n`).join('');
      const names = [...new Set([...url.searchParams.keys()])].sort();
      const canonResource = `/${this.conn.account}${url.pathname}` + names.map((n) => `\n${n.toLowerCase()}:${url.searchParams.getAll(n).join(',')}`).join('');
      const sts = [method, lc('content-encoding'), lc('content-language'), len, lc('content-md5'), lc('content-type'), '', lc('if-modified-since'), lc('if-match'), lc('if-none-match'), lc('if-unmodified-since'), lc('range')].join('\n') + '\n' + canonHeaders + canonResource;
      h.authorization = `SharedKey ${this.conn.account}:${await hmac(this.conn.key, sts)}`;
      const res = await this.f(url, { method, headers: h, body: o.body as BodyInit | undefined });
      if ((res.status === 429 || res.status === 503) && attempt < max) {
        await res.arrayBuffer();
        const ra = Number(res.headers.get('retry-after'));
        await (this.o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))))(Math.min(Number.isFinite(ra) && ra >= 0 ? ra * 1000 : 2 ** attempt * 500, 30_000));
        continue;
      }
      if (res.ok || o.ok?.includes(res.status)) return res;
      const text = method === 'HEAD' ? '' : await res.text();
      const code = res.headers.get('x-ms-error-code') ?? /<Code>([^<]+)<\/Code>/.exec(text)?.[1] ?? undefined;
      throw new BlobError(`Blob ${method} ${pathname} に失敗しました (${res.status}${code ? ` ${code}` : ''})`, res.status, code);
    }
  }

  /** コンテナがなければ作る（既にあれば何もしない）。作ったら true。 */
  async createContainerIfNotExists(container: string): Promise<boolean> {
    const res = await this.request('PUT', encodePath(assertContainerName(container)), { restype: 'container' }, { ok: [409] });
    await res.arrayBuffer();
    return res.status === 201;
  }
  async deleteContainer(container: string): Promise<boolean> {
    const res = await this.request('DELETE', encodePath(assertContainerName(container)), { restype: 'container' }, { ok: [404] });
    await res.arrayBuffer();
    return res.status !== 404;
  }

  /** アップロード（文字列は UTF-8）。BlockBlob の一括アップロードで、大きなファイル（数百 MB 超）は分割が必要（未対応）。 */
  async upload(container: string, blob: string, data: Uint8Array | string, o: UploadOptions = {}): Promise<{ etag: string; lastModified: string }> {
    const body = typeof data === 'string' ? enc.encode(data) : data;
    if (body.byteLength > 256 * 1024 * 1024) throw new RangeError('一括アップロードは 256 MB までです（ブロックに分けて送る実装が必要）');
    const res = await this.request('PUT', encodePath(assertContainerName(container), assertBlobName(blob)), {}, {
      body,
      headers: {
        'x-ms-blob-type': 'BlockBlob', 'content-type': o.contentType ?? (typeof data === 'string' ? 'text/plain; charset=utf-8' : 'application/octet-stream'),
        ...(o.cacheControl ? { 'x-ms-blob-cache-control': o.cacheControl } : {}), ...(o.overwrite === false ? { 'if-none-match': '*' } : {}), ...metaHeaders(o.metadata),
      },
    });
    await res.arrayBuffer();
    return { etag: res.headers.get('etag') ?? '', lastModified: res.headers.get('last-modified') ?? '' };
  }

  /** ダウンロード。なければ undefined。maxBytes（既定 100 MB）を超えるなら読み込まず例外。 */
  async download(container: string, blob: string, o: { maxBytes?: number } = {}): Promise<(BlobProperties & { data: Uint8Array }) | undefined> {
    const res = await this.request('GET', encodePath(assertContainerName(container), assertBlobName(blob)), {}, { ok: [404] });
    if (res.status === 404) { await res.arrayBuffer(); return undefined; }
    const size = Number(res.headers.get('content-length') ?? 0);
    if (size > (o.maxBytes ?? 100 * 1024 * 1024)) { await res.body?.cancel(); throw new RangeError(`サイズ ${size} が maxBytes を超えています`); }
    const data = new Uint8Array(await res.arrayBuffer());
    return { ...propsOf(blob, res.headers), data };
  }
  async downloadText(container: string, blob: string): Promise<string | undefined> {
    const r = await this.download(container, blob);
    return r ? new TextDecoder().decode(r.data) : undefined;
  }
  /** プロパティ（HEAD）。なければ undefined。 */
  async properties(container: string, blob: string): Promise<BlobProperties | undefined> {
    const res = await this.request('HEAD', encodePath(assertContainerName(container), assertBlobName(blob)), {}, { ok: [404] });
    return res.status === 404 ? undefined : propsOf(blob, res.headers);
  }
  async exists(container: string, blob: string): Promise<boolean> { return (await this.properties(container, blob)) !== undefined; }
  /** 削除。なければ false。 */
  async delete(container: string, blob: string): Promise<boolean> {
    const res = await this.request('DELETE', encodePath(assertContainerName(container), assertBlobName(blob)), {}, { ok: [404] });
    await res.arrayBuffer();
    return res.status !== 404;
  }

  /** 一覧（prefix・ページング自動）。maxItems（既定 10000）で打ち切る。 */
  async *list(container: string, o: { prefix?: string; pageSize?: number; maxItems?: number } = {}): AsyncGenerator<Omit<BlobProperties, 'metadata'>> {
    let marker = '', n = 0;
    const max = o.maxItems ?? 10_000;
    do {
      const q: Record<string, string> = { restype: 'container', comp: 'list', maxresults: String(o.pageSize ?? 500) };
      if (o.prefix) q.prefix = o.prefix;
      if (marker) q.marker = marker;
      const xml = await (await this.request('GET', encodePath(assertContainerName(container)), q)).text();
      for (const m of xml.matchAll(/<Blob>([\s\S]*?)<\/Blob>/g)) {
        const b = m[1]!;
        const tag = (t: string) => xmlUnescape(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(b)?.[1] ?? '');
        yield { name: tag('Name'), size: Number(tag('Content-Length')), contentType: tag('Content-Type'), etag: tag('Etag'), lastModified: tag('Last-Modified') };
        if (++n >= max) return;
      }
      marker = xmlUnescape(/<NextMarker>([^<]*)<\/NextMarker>/.exec(xml)?.[1] ?? '');
    } while (marker);
  }
  async listAll(container: string, o: { prefix?: string; maxItems?: number } = {}) {
    const out: Omit<BlobProperties, 'metadata'>[] = [];
    for await (const b of this.list(container, o)) out.push(b);
    return out;
  }

  /** 期限つきの SAS URL（アカウントキーで署名する service SAS）。ブラウザから直接アップロード（'cw'）・ダウンロード（'r'）させる。 */
  async sasUrl(container: string, blob: string | undefined, o: SasOptions): Promise<string> {
    assertContainerName(container);
    if (blob !== undefined) assertBlobName(blob);
    if (!/^(?:r?a?c?w?d?l?)$/.test(o.permissions) || !o.permissions) throw new RangeError("permissions は 'racwdl' をこの順で（例: 'r'・'cw'）");
    if (blob !== undefined && o.permissions.includes('l')) throw new RangeError("l（一覧）はコンテナの SAS だけ");
    const sec = o.expiresInSec ?? 900;
    if (!(sec > 0) || sec > 7 * 86400) throw new RangeError('expiresInSec は 1 秒〜7 日');
    const now = this.now();
    const start = iso(new Date(now.getTime() - 5 * 60_000)); // 時計のずれの吸収
    const expiry = iso(new Date(now.getTime() + sec * 1000));
    const version = '2022-11-02', sr = blob === undefined ? 'c' : 'b', spr = o.protocol ?? 'https';
    const resource = `/blob/${this.conn.account}/${container}${blob === undefined ? '' : '/' + blob}`;
    const sts = [o.permissions, start, expiry, resource, '', '', spr, version, sr, '', '', '', o.contentDisposition ?? '', '', '', o.contentType ?? ''].join('\n');
    const q = new URLSearchParams({ sv: version, spr, st: start, se: expiry, sr, sp: o.permissions });
    if (o.contentDisposition) q.set('rscd', o.contentDisposition);
    if (o.contentType) q.set('rsct', o.contentType);
    q.set('sig', await hmac(this.conn.key, sts));
    return `${this.conn.endpoint}${encodePath(container, blob)}?${q}`;
  }
}

function propsOf(name: string, h: Headers): BlobProperties {
  const metadata: Record<string, string> = {};
  h.forEach((v, k) => { if (k.startsWith('x-ms-meta-')) metadata[k.slice(10)] = v; });
  return { name, size: Number(h.get('content-length') ?? 0), contentType: h.get('content-type') ?? '', etag: h.get('etag') ?? '', lastModified: h.get('last-modified') ?? '', metadata };
}
