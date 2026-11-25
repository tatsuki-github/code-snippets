// 公開鍵（JWKS）で JWT を検証する。OIDC の ID トークン・外部 IdP（Entra ID / Auth0 / Cognito / Google）のアクセストークン向け。
// - RS256 / RS384 / RS512 / PS256 / ES256 / ES384 / EdDSA。許可するアルゴリズムは必ず指定する（alg=none・HS256 への差し替えを防ぐ）
// - kid で鍵を選ぶ。知らない kid が来たら JWKS を取り直す（鍵のローテーション）。取り直しは間隔を空ける（攻撃者に連打させない）
// - iss / aud / exp / nbf / iat / nonce / azp を検証し、時計のずれ（既定 60 秒）を許す
// Web Crypto だけを使う（Node.js 20+ / Workers / Deno / ブラウザ）。

export type Jwk = JsonWebKey & { kid?: string; alg?: string; use?: string; kty: string };
export type JwtHeader = { alg: string; kid?: string; typ?: string; crit?: string[] };
export type JwtClaims = { iss?: string; sub?: string; aud?: string | string[]; exp?: number; nbf?: number; iat?: number; nonce?: string; azp?: string; [k: string]: unknown };

export class JwtError extends Error {
  constructor(
    readonly code: 'malformed' | 'alg' | 'kid' | 'signature' | 'expired' | 'not_yet_valid' | 'issuer' | 'audience' | 'nonce' | 'claims' | 'jwks',
    message: string,
  ) {
    super(message);
  }
}

const ALGS: Record<string, { import: RsaHashedImportParams | EcKeyImportParams | Algorithm; verify: Algorithm | RsaPssParams | EcdsaParams; kty: string; crv?: string }> = {
  RS256: { import: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, verify: { name: 'RSASSA-PKCS1-v1_5' }, kty: 'RSA' },
  RS384: { import: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-384' }, verify: { name: 'RSASSA-PKCS1-v1_5' }, kty: 'RSA' },
  RS512: { import: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' }, verify: { name: 'RSASSA-PKCS1-v1_5' }, kty: 'RSA' },
  PS256: { import: { name: 'RSA-PSS', hash: 'SHA-256' }, verify: { name: 'RSA-PSS', saltLength: 32 } as RsaPssParams, kty: 'RSA' },
  ES256: { import: { name: 'ECDSA', namedCurve: 'P-256' }, verify: { name: 'ECDSA', hash: 'SHA-256' } as EcdsaParams, kty: 'EC', crv: 'P-256' },
  ES384: { import: { name: 'ECDSA', namedCurve: 'P-384' }, verify: { name: 'ECDSA', hash: 'SHA-384' } as EcdsaParams, kty: 'EC', crv: 'P-384' },
  EdDSA: { import: { name: 'Ed25519' }, verify: { name: 'Ed25519' }, kty: 'OKP', crv: 'Ed25519' },
};

const b64urlBytes = (s: string) => {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new JwtError('malformed', 'base64url ではない文字がある');
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const b64urlJson = <T>(s: string): T => {
  try {
    return JSON.parse(new TextDecoder().decode(b64urlBytes(s))) as T;
  } catch (e) {
    throw e instanceof JwtError ? e : new JwtError('malformed', 'JSON として読めない');
  }
};

/** 署名を検証せずに中身を見る（ログ・どの IdP 宛てか振り分ける用。信用してはいけない） */
export function decodeUnverified(token: string) {
  const parts = token.split('.');
  if (parts.length !== 3) throw new JwtError('malformed', 'JWT は 3 つの部分（ヘッダー.本文.署名）');
  return { header: b64urlJson<JwtHeader>(parts[0]!), claims: b64urlJson<JwtClaims>(parts[1]!), parts };
}

/** JWKS の取得と鍵の保持。kid が無ければ取り直す（minRefetchMs より短い間隔では取り直さない） */
export class JwksCache {
  #keys: Jwk[] = [];
  #fetchedAt = -Infinity;
  #inflight: Promise<void> | null = null;
  #imported = new Map<string, CryptoKey>();
  constructor(
    private readonly source: string | (() => Promise<{ keys: Jwk[] }>),
    private readonly opts: { maxAgeMs?: number; minRefetchMs?: number; fetch?: typeof fetch; now?: () => number } = {},
  ) {}
  #now() {
    return (this.opts.now ?? Date.now)();
  }
  async #load() {
    this.#inflight ??= (async () => {
      try {
        const src = this.source;
        const body =
          typeof src === 'function'
            ? await src()
            : await (
                await (this.opts.fetch ?? fetch)(src, { headers: { accept: 'application/json' } }).then((r) => {
                  if (!r.ok) throw new JwtError('jwks', `JWKS の取得に失敗: HTTP ${r.status}`);
                  return r;
                })
              ).json();
        if (!body || !Array.isArray((body as { keys?: unknown }).keys)) throw new JwtError('jwks', 'JWKS に keys が無い');
        this.#keys = (body as { keys: Jwk[] }).keys;
        this.#imported.clear();
        this.#fetchedAt = this.#now();
      } finally {
        this.#inflight = null;
      }
    })();
    return this.#inflight;
  }
  async key(header: JwtHeader): Promise<CryptoKey> {
    const spec = ALGS[header.alg]!;
    const age = this.#now() - this.#fetchedAt;
    if (age > (this.opts.maxAgeMs ?? 3_600_000)) await this.#load();
    const pick = () =>
      this.#keys.filter(
        (k) =>
          k.kty === spec.kty &&
          (!spec.crv || k.crv === spec.crv) &&
          (!k.use || k.use === 'sig') &&
          (!k.alg || k.alg === header.alg) &&
          (header.kid === undefined || k.kid === header.kid),
      );
    let cands = pick();
    if (!cands.length && this.#now() - this.#fetchedAt >= (this.opts.minRefetchMs ?? 60_000)) {
      await this.#load();
      cands = pick();
    }
    if (!cands.length) throw new JwtError('kid', `鍵が見つからない（kid=${header.kid ?? 'なし'}, alg=${header.alg}）`);
    if (header.kid === undefined && cands.length > 1) throw new JwtError('kid', 'kid の無いトークンに対して候補の鍵が複数ある');
    const jwk = cands[0]!;
    const cacheKey = `${header.alg}:${jwk.kid ?? JSON.stringify(jwk)}`;
    let k = this.#imported.get(cacheKey);
    if (!k) {
      const { kid: _k, alg: _a, use: _u, key_ops: _o, ...pub } = jwk as Jwk & { key_ops?: string[] };
      if ('d' in pub) throw new JwtError('jwks', 'JWKS に秘密鍵（d）が含まれている');
      k = await crypto.subtle.importKey('jwk', pub as JsonWebKey, spec.import, false, ['verify']);
      this.#imported.set(cacheKey, k);
    }
    return k;
  }
}

export type VerifyOptions = {
  algorithms: string[];
  issuer: string | string[];
  audience: string | string[];
  /** 時計のずれの許容（秒） */
  clockToleranceSec?: number;
  /** ID トークンの nonce（ログイン開始時に保存した値） */
  nonce?: string;
  /** iat からの最大経過（秒）。古すぎるトークンを拒む */
  maxAgeSec?: number;
  requiredClaims?: string[];
  /** typ の期待値（アクセストークンなら 'at+jwt' など） */
  typ?: string;
  now?: () => number;
};

export async function verifyJwt(token: string, keys: JwksCache | CryptoKey, opts: VerifyOptions): Promise<{ header: JwtHeader; claims: JwtClaims }> {
  const { header, claims, parts } = decodeUnverified(token);
  if (!opts.algorithms.length) throw new JwtError('alg', '許可するアルゴリズムを指定する');
  if (!opts.algorithms.includes(header.alg) || !ALGS[header.alg]) throw new JwtError('alg', `許可していないアルゴリズム: ${header.alg}`);
  if (header.crit?.length) throw new JwtError('malformed', `未対応の crit ヘッダー: ${header.crit.join(',')}`);
  if (opts.typ && header.typ?.toLowerCase() !== opts.typ.toLowerCase()) throw new JwtError('claims', `typ が違う: ${header.typ}`);
  const key = keys instanceof JwksCache ? await keys.key(header) : keys;
  const spec = ALGS[header.alg]!;
  const ok = await crypto.subtle.verify(spec.verify, key, b64urlBytes(parts[2]!), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) throw new JwtError('signature', '署名が一致しない');

  const now = Math.floor((opts.now ?? Date.now)() / 1000);
  const skew = opts.clockToleranceSec ?? 60;
  const num = (k: 'exp' | 'nbf' | 'iat') => {
    const v = claims[k];
    if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v))) throw new JwtError('claims', `${k} が数値ではない`);
    return v as number | undefined;
  };
  const exp = num('exp'),
    nbf = num('nbf'),
    iat = num('iat');
  if (exp === undefined) throw new JwtError('claims', 'exp が無い');
  if (now - skew >= exp) throw new JwtError('expired', '有効期限切れ');
  if (nbf !== undefined && now + skew < nbf) throw new JwtError('not_yet_valid', 'まだ有効になっていない（nbf）');
  if (iat !== undefined && iat > now + skew) throw new JwtError('claims', 'iat が未来');
  if (opts.maxAgeSec !== undefined && (iat === undefined || now - iat > opts.maxAgeSec + skew)) throw new JwtError('expired', '発行から時間が経ちすぎ（maxAge）');
  const issuers = ([] as string[]).concat(opts.issuer);
  if (!claims.iss || !issuers.includes(claims.iss)) throw new JwtError('issuer', `発行者が違う: ${claims.iss}`);
  const auds = ([] as string[]).concat(claims.aud ?? []);
  const want = ([] as string[]).concat(opts.audience);
  if (!auds.some((a) => want.includes(a))) throw new JwtError('audience', `宛先が違う: ${auds.join(',')}`);
  // OIDC: aud が複数なら azp が自分であること
  if (auds.length > 1 && claims.azp !== undefined && !want.includes(claims.azp)) throw new JwtError('audience', `azp が違う: ${claims.azp}`);
  if (opts.nonce !== undefined && claims.nonce !== opts.nonce) throw new JwtError('nonce', 'nonce が一致しない（リプレイの可能性）');
  for (const c of opts.requiredClaims ?? []) if (claims[c] === undefined) throw new JwtError('claims', `${c} が無い`);
  return { header, claims };
}

/** OIDC Discovery から jwks_uri と issuer を得る */
export async function discover(issuer: string, fetchFn: typeof fetch = fetch) {
  const url = issuer.replace(/\/$/, '') + '/.well-known/openid-configuration';
  const res = await fetchFn(url);
  if (!res.ok) throw new JwtError('jwks', `Discovery の取得に失敗: HTTP ${res.status}`);
  const conf = (await res.json()) as { issuer?: string; jwks_uri?: string };
  if (conf.issuer !== issuer) throw new JwtError('issuer', `Discovery の issuer が一致しない: ${conf.issuer}`);
  if (!conf.jwks_uri || !conf.jwks_uri.startsWith('https://')) throw new JwtError('jwks', 'jwks_uri が https ではない');
  return { issuer: conf.issuer, jwksUri: conf.jwks_uri };
}
