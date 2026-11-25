// HTTP Message Signatures（RFC 9421）と Content-Digest（RFC 9530）。サービス間の API 呼び出し・Webhook の送受信で、
// メソッド・URL・本文のハッシュ・選んだヘッダーに署名し、改ざん・なりすまし・古い要求の再送を防ぐ。
// - 対応: hmac-sha256 / ed25519 / ecdsa-p256-sha256 / rsa-pss-sha512 / rsa-v1_5-sha256（Web Crypto）
// - 派生コンポーネント: @method @target-uri @authority @scheme @request-target @path @query（と通常のヘッダー）
// - 検証では「署名に含めるべき項目」を受け手が決める（送り手が選んだ項目だけを信じない）。created の古さ・expires・nonce の再利用も確かめる
// 構造化フィールド（RFC 8941）は署名に必要な範囲だけを読む簡易版。

export type Alg = 'hmac-sha256' | 'ed25519' | 'ecdsa-p256-sha256' | 'rsa-pss-sha512' | 'rsa-v1_5-sha256';

export class SignatureError extends Error {}

const ALG: Record<Alg, { sign: Algorithm | RsaPssParams | EcdsaParams }> = {
  'hmac-sha256': { sign: { name: 'HMAC' } },
  ed25519: { sign: { name: 'Ed25519' } },
  'ecdsa-p256-sha256': { sign: { name: 'ECDSA', hash: 'SHA-256' } as EcdsaParams },
  'rsa-pss-sha512': { sign: { name: 'RSA-PSS', saltLength: 64 } as RsaPssParams },
  'rsa-v1_5-sha256': { sign: { name: 'RSASSA-PKCS1-v1_5' } },
};

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export type Message = { method: string; url: string; headers: Headers | Record<string, string> };

const header = (m: Message, name: string) => {
  const h = m.headers instanceof Headers ? m.headers.get(name) : (Object.entries(m.headers).find(([k]) => k.toLowerCase() === name)?.[1] ?? null);
  // 複数の値・前後の空白は RFC 9421 2.1 のとおり「, 」でつなぎ、前後を詰める
  return h === null
    ? null
    : h
        .split(/\r?\n/)
        .map((x) => x.trim())
        .join(', ');
};

function componentValue(m: Message, c: string) {
  const u = new URL(m.url);
  switch (c) {
    case '@method':
      return m.method.toUpperCase();
    case '@target-uri':
      return u.href;
    case '@authority':
      return u.host.toLowerCase();
    case '@scheme':
      return u.protocol.slice(0, -1).toLowerCase();
    case '@request-target':
      return u.pathname + u.search;
    case '@path':
      return u.pathname;
    case '@query':
      return u.search || '?';
    default: {
      if (c.startsWith('@')) throw new SignatureError(`未対応の派生コンポーネント: ${c}`);
      const v = header(m, c);
      if (v === null) throw new SignatureError(`署名する項目 ${c} がメッセージに無い`);
      return v;
    }
  }
}

export type SigParams = { created?: number; expires?: number; keyid?: string; alg?: Alg; nonce?: string; tag?: string };

const serializeParams = (components: string[], p: SigParams) => {
  let s = `(${components.map((c) => `"${c}"`).join(' ')})`;
  if (p.created !== undefined) s += `;created=${p.created}`;
  if (p.expires !== undefined) s += `;expires=${p.expires}`;
  if (p.keyid !== undefined) s += `;keyid="${p.keyid}"`;
  if (p.alg !== undefined) s += `;alg="${p.alg}"`;
  if (p.nonce !== undefined) s += `;nonce="${p.nonce}"`;
  if (p.tag !== undefined) s += `;tag="${p.tag}"`;
  return s;
};

/** 署名の土台（signature base）。RFC 9421 2.5 */
export function signatureBase(m: Message, components: string[], paramsValue: string) {
  const seen = new Set<string>();
  const lines = components.map((c) => {
    const name = c.toLowerCase();
    if (seen.has(name)) throw new SignatureError(`同じ項目が 2 回: ${name}`);
    seen.add(name);
    const v = componentValue(m, name);
    if (/[\r\n]/.test(v)) throw new SignatureError(`${name} に改行がある`);
    return `"${name}": ${v}`;
  });
  return [...lines, `"@signature-params": ${paramsValue}`].join('\n');
}

export type SignOptions = {
  label?: string;
  components: string[];
  key: CryptoKey;
  alg: Alg;
  keyid: string;
  created?: number;
  expiresInSec?: number;
  nonce?: string;
  tag?: string;
  includeAlg?: boolean;
};

/** Signature-Input と Signature ヘッダーの値を作る */
export async function signMessage(m: Message, o: SignOptions) {
  const label = o.label ?? 'sig1';
  if (!/^[a-z*][a-z0-9_.*-]*$/.test(label)) throw new SignatureError('label は小文字の英数字');
  const created = o.created ?? Math.floor(Date.now() / 1000);
  const params: SigParams = {
    created,
    keyid: o.keyid,
    ...(o.expiresInSec ? { expires: created + o.expiresInSec } : {}),
    ...(o.includeAlg === false ? {} : { alg: o.alg }),
    ...(o.nonce ? { nonce: o.nonce } : {}),
    ...(o.tag ? { tag: o.tag } : {}),
  };
  const pv = serializeParams(
    o.components.map((c) => c.toLowerCase()),
    params,
  );
  const base = signatureBase(m, o.components, pv);
  const sig = await crypto.subtle.sign(ALG[o.alg].sign, o.key, new TextEncoder().encode(base));
  return { 'signature-input': `${label}=${pv}`, signature: `${label}=:${b64(sig)}:` };
}

/** 構造化フィールドの辞書の簡易パーサー（signature-input / signature 用） */
export function parseDictionary(s: string): Map<string, string> {
  const out = new Map<string, string>();
  let i = 0;
  while (i < s.length) {
    while (s[i] === ' ' || s[i] === ',') i++;
    const km = /^[a-z*][a-z0-9_.*-]*/.exec(s.slice(i));
    if (!km) break;
    const key = km[0];
    i += key.length;
    if (s[i] !== '=') throw new SignatureError(`辞書の値が無い: ${key}`);
    i++;
    let depth = 0,
      q = false;
    const start = i;
    for (; i < s.length; i++) {
      const c = s[i];
      if (q) {
        if (c === '\\') i++;
        else if (c === '"') q = false;
      } else if (c === '"') q = true;
      else if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ',' && depth === 0) break;
    }
    out.set(key, s.slice(start, i).trim());
  }
  return out;
}

function parseInput(v: string): { components: string[]; params: SigParams; raw: string } {
  const m = /^\(([^)]*)\)(.*)$/.exec(v);
  if (!m) throw new SignatureError('Signature-Input の形が不正');
  const components = [...m[1]!.matchAll(/"([^"]+)"(;[^\s"]*)?/g)].map((x) => {
    if (x[2]) throw new SignatureError(`項目のパラメーターは未対応: ${x[0]}`);
    return x[1]!;
  });
  const params: SigParams = {};
  for (const p of m[2]!.matchAll(/;([a-z]+)=("(?:[^"\\]|\\.)*"|-?\d+)/g)) {
    const k = p[1]!,
      raw = p[2]!;
    const val = raw.startsWith('"') ? raw.slice(1, -1) : Number(raw);
    (params as Record<string, unknown>)[k] = val;
  }
  return { components, params, raw: v };
}

export type VerifyOptions = {
  /** keyid → 鍵とアルゴリズム（受け手が決める。メッセージの alg だけを信じない） */
  resolveKey: (keyid: string) => Promise<{ key: CryptoKey; alg: Alg } | null> | { key: CryptoKey; alg: Alg } | null;
  /** 署名に必ず含まれているべき項目 */
  required: string[];
  label?: string;
  /** created からの最大経過（秒） */
  maxAgeSec?: number;
  clockSkewSec?: number;
  /** nonce の再利用の確認（未使用なら記録して true） */
  checkNonce?: (keyid: string, nonce: string) => Promise<boolean> | boolean;
  requireNonce?: boolean;
  tag?: string;
  now?: () => number;
};

export async function verifyMessage(m: Message, o: VerifyOptions) {
  const inputs = parseDictionary(header(m, 'signature-input') ?? '');
  const sigs = parseDictionary(header(m, 'signature') ?? '');
  const label = o.label ?? [...inputs.keys()].find((k) => sigs.has(k));
  if (!label || !inputs.has(label) || !sigs.has(label)) throw new SignatureError('署名が無い');
  const { components, params, raw } = parseInput(inputs.get(label)!);
  const lc = components.map((c) => c.toLowerCase());
  for (const r of o.required) if (!lc.includes(r.toLowerCase())) throw new SignatureError(`署名に ${r} が含まれていない`);
  if (o.tag !== undefined && params.tag !== o.tag) throw new SignatureError('tag が違う（別の用途の署名）');
  const now = Math.floor((o.now ?? Date.now)() / 1000);
  const skew = o.clockSkewSec ?? 30;
  if (typeof params.created !== 'number') throw new SignatureError('created が無い');
  if (params.created > now + skew) throw new SignatureError('created が未来');
  if (now - params.created > (o.maxAgeSec ?? 300) + skew) throw new SignatureError('署名が古い（再送の可能性）');
  if (typeof params.expires === 'number' && now - skew >= params.expires) throw new SignatureError('署名の有効期限切れ');
  if (!params.keyid) throw new SignatureError('keyid が無い');
  const k = await o.resolveKey(params.keyid);
  if (!k) throw new SignatureError(`知らない keyid: ${params.keyid}`);
  if (params.alg !== undefined && params.alg !== k.alg) throw new SignatureError(`alg が鍵と合わない: ${params.alg}`);
  const sm = /^:([A-Za-z0-9+/]*={0,2}):$/.exec(sigs.get(label)!);
  if (!sm) throw new SignatureError('Signature の形が不正');
  const base = signatureBase(m, components, raw);
  const ok = await crypto.subtle.verify(ALG[k.alg].sign, k.key, unb64(sm[1]!), new TextEncoder().encode(base));
  if (!ok) throw new SignatureError('署名が一致しない');
  if (o.requireNonce && !params.nonce) throw new SignatureError('nonce が無い');
  if (params.nonce && o.checkNonce && !(await o.checkNonce(params.keyid, params.nonce))) throw new SignatureError('nonce の再利用（再送）');
  return { label, keyid: params.keyid, components: lc, created: params.created };
}

/** Content-Digest（RFC 9530）の値。本文の改ざんを署名で守るには、これを "content-digest" として署名に含める */
export async function contentDigest(body: string | Uint8Array, alg: 'sha-256' | 'sha-512' = 'sha-256') {
  const d = await crypto.subtle.digest(alg === 'sha-256' ? 'SHA-256' : 'SHA-512', (typeof body === 'string' ? new TextEncoder().encode(body) : body) as BufferSource);
  return `${alg}=:${b64(d)}:`;
}

export async function verifyContentDigest(headerValue: string | null, body: string | Uint8Array) {
  if (!headerValue) throw new SignatureError('Content-Digest が無い');
  const entries = parseDictionary(headerValue);
  const known = [...entries.keys()].filter((k) => k === 'sha-256' || k === 'sha-512');
  if (!known.length) throw new SignatureError('対応するハッシュ（sha-256 / sha-512）が無い');
  for (const alg of known)
    if ((await contentDigest(body, alg as 'sha-256' | 'sha-512')) !== `${alg}=${entries.get(alg)}`) throw new SignatureError(`本文のハッシュが一致しない（${alg}）`);
  return true;
}

export const importHmacKey = (secret: Uint8Array | string) =>
  crypto.subtle.importKey('raw', (typeof secret === 'string' ? new TextEncoder().encode(secret) : secret) as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
