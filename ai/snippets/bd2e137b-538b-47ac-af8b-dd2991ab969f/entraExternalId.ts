/**
 * Microsoft Entra のアクセス トークン（Workforce テナント・External ID（CIAM）テナントの両方）を、API 側で jose により検証する。
 * - 鍵: createRemoteJWKSet でテナントの JWKS（discovery/v2.0/keys）を取得・キャッシュする。テストや閉域では createLocalJWKSet に差し替える。
 * - 確認: 署名（RS256 のみ）・issuer・audience・exp / nbf（時計のずれを許容）・tid・scp（委任）/ roles（アプリ）・クライアント（azp / appid）。
 * - 失敗は EntraTokenError（401: invalid_token、403: insufficient_scope）にし、WWW-Authenticate の値も返す。
 * issuer の形:
 *   Workforce v2: https://login.microsoftonline.com/<テナントID>/v2.0（v1 トークンは https://sts.windows.net/<テナントID>/）
 *   External ID : https://<テナントID>.ciamlogin.com/<テナントID>/v2.0（ポータルの authority は https://<テナント名>.ciamlogin.com/<テナントID>/v2.0
 *                 だが、メタデータとトークンの iss はテナント ID のホストになる。実際のトークンの iss を一度確認して extraIssuers で足す）
 * 前提: API のアプリ登録で「API の公開」（スコープ / アプリ ロール）を設定し、マニフェストの requestedAccessTokenVersion を 2 にする。
 * 注意: Microsoft Graph 向けのトークン（aud が Graph）は自前の API では検証できない（署名の形が違う）。自分の API のスコープでトークンを取る。
 * Auth.js（next-auth）を使わない Express / Hono / Route Handler でも使える（依存は jose だけ）。
 */
import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';

export type EntraTenantKind = 'workforce' | 'external-id';

export interface EntraVerifierConfig {
  kind: EntraTenantKind;
  /** テナント ID（GUID）。 */
  tenantId: string;
  /** 受け付ける aud（API のクライアント ID と、Application ID URI（api://...）の両方を入れておくと v1 / v2 の差で困らない）。 */
  audience: string | string[];
  /** v1 トークン（iss が sts.windows.net）も受け付ける（Workforce のみ）。既定 false。 */
  acceptV1Tokens?: boolean;
  /** 追加で受け付ける issuer（実際のトークンで確認したもの）。 */
  extraIssuers?: string[];
  /** 呼び出しを許すクライアント（azp / appid）。空なら見ない。 */
  allowedClientIds?: string[];
  /** 時計のずれの許容（秒）。既定 120。Microsoft は最大 5 分のずれを想定する。 */
  clockToleranceSec?: number;
  /** 鍵の取得先を差し替える（テストは createLocalJWKSet、閉域ではキャッシュ済みの JWKS）。既定はテナントの JWKS。 */
  keys?: JWTVerifyGetKey;
  /** JWKS 取得のタイムアウト（ミリ秒、既定 5000）。 */
  jwksTimeoutMs?: number;
}

export interface Requirement {
  /** 委任トークン（ユーザー）に要るスコープ（scp）。全部が要る。 */
  scopes?: string[];
  /** アプリ トークン（client credentials）または割り当てられたロール（roles）。どれか 1 つで足りる。 */
  roles?: string[];
}

export interface EntraClaims {
  /** ユーザー（またはサービス プリンシパル）の不変の ID（oid）。 */
  oid: string;
  sub: string;
  tid: string;
  /** 呼び出し元のクライアント（azp / appid）。 */
  clientId: string | null;
  scopes: string[];
  roles: string[];
  /** ユーザーの委任トークンか、アプリだけのトークンか。 */
  isAppOnly: boolean;
  name: string | null;
  preferredUsername: string | null;
  raw: JWTPayload;
}

export class EntraTokenError extends Error {
  constructor(
    readonly status: 401 | 403,
    readonly code: 'invalid_request' | 'invalid_token' | 'insufficient_scope',
    message: string,
    readonly requiredScope?: string,
  ) {
    super(message);
    this.name = 'EntraTokenError';
  }
  /** WWW-Authenticate ヘッダーの値（RFC 6750）。ヘッダーは ASCII だけなので、説明は英語の定型文にする（日本語の message は本文で返す）。 */
  get wwwAuthenticate(): string {
    const parts = [`error="${this.code}"`, `error_description="${DESCRIPTIONS[this.code]}"`];
    if (this.requiredScope) parts.push(`scope="${this.requiredScope}"`);
    return `Bearer ${parts.join(', ')}`;
  }
}

const DESCRIPTIONS: Record<EntraTokenError['code'], string> = {
  invalid_request: 'The access token is missing',
  invalid_token: 'The access token is invalid or expired',
  insufficient_scope: 'The access token lacks the required scope or role',
};

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** External ID のトークン・メタデータの issuer。 */
export function entraExternalIdIssuer(tenantId: string): string {
  assertTenantId(tenantId);
  return `https://${tenantId}.ciamlogin.com/${tenantId}/v2.0`;
}

/** External ID の authority（ポータル・MSAL に書く形。テナント名はサブドメイン、例: contoso → contoso.ciamlogin.com）。 */
export function entraExternalIdAuthority(tenantSubdomain: string, tenantId: string): string {
  assertTenantId(tenantId);
  if (!/^[a-z0-9-]+$/i.test(tenantSubdomain)) throw new Error(`テナント名（サブドメイン）が不正です: ${tenantSubdomain}`);
  return `https://${tenantSubdomain.toLowerCase()}.ciamlogin.com/${tenantId}/v2.0`;
}

/** テナントの issuer（受け付ける順）。 */
export function entraIssuers(c: Pick<EntraVerifierConfig, 'kind' | 'tenantId' | 'acceptV1Tokens' | 'extraIssuers'>): string[] {
  assertTenantId(c.tenantId);
  const base =
    c.kind === 'external-id'
      ? [entraExternalIdIssuer(c.tenantId)]
      : [`https://login.microsoftonline.com/${c.tenantId}/v2.0`, ...(c.acceptV1Tokens ? [`https://sts.windows.net/${c.tenantId}/`] : [])];
  return [...base, ...(c.extraIssuers ?? [])];
}

/** テナントの JWKS の URL。 */
export function entraJwksUrl(kind: EntraTenantKind, tenantId: string): URL {
  assertTenantId(tenantId);
  return new URL(
    kind === 'external-id'
      ? `https://${tenantId}.ciamlogin.com/${tenantId}/discovery/v2.0/keys`
      : `https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`,
  );
}

function assertTenantId(tenantId: string) {
  if (!GUID.test(tenantId)) throw new Error(`テナント ID は GUID で指定してください: ${tenantId}`);
}

/** Authorization: Bearer <token> を取り出す。なければ EntraTokenError(401)。 */
export function bearerToken(req: Request | Headers): string {
  const h = (req instanceof Headers ? req : req.headers).get('authorization') ?? '';
  const m = /^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]*)\s*$/i.exec(h);
  if (!m) throw new EntraTokenError(401, 'invalid_request', 'Bearer トークンがありません');
  return m[1]!;
}

/** 検証器を作る。鍵のキャッシュを共有するため、アプリで 1 つを使い回す。 */
export function createEntraTokenVerifier(config: EntraVerifierConfig) {
  const issuers = entraIssuers(config);
  const audience = Array.isArray(config.audience) ? config.audience : [config.audience];
  if (!audience.length || audience.some((a) => !a)) throw new Error('audience を指定してください');
  const keys =
    config.keys ??
    createRemoteJWKSet(entraJwksUrl(config.kind, config.tenantId), {
      timeoutDuration: config.jwksTimeoutMs ?? 5000,
      cooldownDuration: 30_000, // 未知の kid が来たときの再取得の間隔（鍵の更新に追従しつつ、取得の連打を防ぐ）
      cacheMaxAge: 10 * 60_000,
    });
  const tenantId = config.tenantId.toLowerCase();

  /** トークンを検証してクレームを返す。requirement を満たさなければ 403。 */
  async function verify(token: string, requirement: Requirement = {}): Promise<EntraClaims> {
    let payload: JWTPayload;
    try {
      ({ payload } = await jwtVerify(token, keys, {
        issuer: issuers,
        audience,
        algorithms: ['RS256'],
        clockTolerance: config.clockToleranceSec ?? 120,
        requiredClaims: ['exp', 'iat', 'tid', 'sub'],
      }));
    } catch (e) {
      throw toTokenError(e);
    }
    if (String(payload.tid).toLowerCase() !== tenantId) throw new EntraTokenError(401, 'invalid_token', 'テナントが一致しません');
    const claims = toClaims(payload);
    if (config.allowedClientIds?.length && (!claims.clientId || !config.allowedClientIds.includes(claims.clientId))) {
      throw new EntraTokenError(403, 'insufficient_scope', '許可されていないクライアントです');
    }
    authorize(claims, requirement);
    return claims;
  }

  /** Request の Authorization ヘッダーから検証する。 */
  async function verifyRequest(req: Request, requirement?: Requirement): Promise<EntraClaims> {
    return verify(bearerToken(req), requirement);
  }

  return { verify, verifyRequest, issuers };
}

function toClaims(p: JWTPayload): EntraClaims {
  const scopes = typeof p.scp === 'string' ? p.scp.split(' ').filter(Boolean) : [];
  const roles = Array.isArray(p.roles) ? p.roles.filter((r): r is string => typeof r === 'string') : [];
  const clientId = typeof p.azp === 'string' ? p.azp : typeof p.appid === 'string' ? p.appid : null;
  // idtyp=app（任意クレーム）か、scp がなく oid === sub ならアプリだけのトークン
  const isAppOnly = p.idtyp === 'app' || (scopes.length === 0 && typeof p.oid === 'string' && p.oid === p.sub);
  return {
    oid: typeof p.oid === 'string' ? p.oid : String(p.sub),
    sub: String(p.sub),
    tid: String(p.tid),
    clientId,
    scopes,
    roles,
    isAppOnly,
    name: typeof p.name === 'string' ? p.name : null,
    preferredUsername: typeof p.preferred_username === 'string' ? p.preferred_username : null,
    raw: p,
  };
}

/** 要件の判定（スコープは全部、ロールはどれか）。両方を指定したらどちらかを満たせばよい。 */
export function authorize(claims: Pick<EntraClaims, 'scopes' | 'roles' | 'isAppOnly'>, req: Requirement): void {
  const needScopes = req.scopes ?? [];
  const needRoles = req.roles ?? [];
  if (!needScopes.length && !needRoles.length) return;
  const scopeOk = needScopes.length > 0 && !claims.isAppOnly && needScopes.every((s) => claims.scopes.includes(s));
  const roleOk = needRoles.length > 0 && needRoles.some((r) => claims.roles.includes(r));
  if (scopeOk || roleOk) return;
  throw new EntraTokenError(403, 'insufficient_scope', '必要なスコープまたはロールがありません', needScopes.join(' ') || undefined);
}

function toTokenError(e: unknown): EntraTokenError {
  if (e instanceof EntraTokenError) return e;
  if (e instanceof errors.JWTExpired) return new EntraTokenError(401, 'invalid_token', 'トークンの有効期限が切れています');
  if (e instanceof errors.JWTClaimValidationFailed) return new EntraTokenError(401, 'invalid_token', `クレームが不正です（${e.claim}）`);
  if (e instanceof errors.JWKSTimeout) return new EntraTokenError(401, 'invalid_token', '署名の鍵を取得できませんでした（時間切れ）');
  if (e instanceof errors.JOSEError) return new EntraTokenError(401, 'invalid_token', `トークンを検証できません（${e.code}）`);
  // JWKS の取得失敗（ネットワーク）などはサーバー側の問題なので 401 にせず投げ直す（500 / 503 として扱う）
  throw e;
}

/** EntraTokenError を Response にする（Route Handler / Hono 用）。それ以外の例外は投げ直す。 */
export function tokenErrorResponse(e: unknown): Response {
  if (!(e instanceof EntraTokenError)) throw e;
  return Response.json({ error: e.code, message: e.message }, { status: e.status, headers: { 'www-authenticate': e.wwwAuthenticate } });
}
