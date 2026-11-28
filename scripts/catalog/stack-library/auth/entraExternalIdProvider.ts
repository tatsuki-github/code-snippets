/**
 * Microsoft Entra External ID（CIAM。顧客向けのサインイン）を Auth.js（next-auth v5）の MicrosoftEntraID プロバイダーで使う設定。
 * - issuer は https://<テナントID>.ciamlogin.com/<テナントID>/v2.0。Auth.js（oauth4webapi）はメタデータの issuer と完全一致を求めるため、
 *   ポータルに出る authority（https://<テナント名>.ciamlogin.com/<テナントID>/v2.0）ではなくテナント ID のホストを使う。
 * - 既定のプロバイダーは Microsoft Graph からプロフィール写真を取りに行く（User.Read）。External ID では不要なことが多いので、
 *   scope を OIDC だけにし、profile() で Graph を呼ばない。
 * - id を変えられる（Workforce 用の microsoft-entra-id と並べるとき）。リダイレクト URI は /api/auth/callback/<id>。
 * 前提: External ID テナントにアプリを登録し、ユーザー フローにアプリを紐づける。email を ID トークンに入れるにはトークン構成で email を追加する。
 */
import MicrosoftEntraID from 'next-auth/providers/microsoft-entra-id';
import { entraExternalIdIssuer } from './entraExternalId';

export interface EntraExternalIdProviderOptions {
  clientId: string;
  clientSecret: string;
  tenantId: string;
  /** プロバイダーの id（既定 'entra-external-id'）。 */
  id?: string;
  /** サインイン画面に出す名前。 */
  name?: string;
  /** 追加のスコープ（自分の API を呼ぶなら api://<API のクライアント ID>/<スコープ> を足す）。 */
  extraScopes?: string[];
}

export function createEntraExternalIdProvider(o: EntraExternalIdProviderOptions) {
  if (!o.clientId || !o.clientSecret) throw new Error('External ID のクライアント ID とシークレットを指定してください');
  return MicrosoftEntraID({
    id: o.id ?? 'entra-external-id',
    name: o.name ?? 'Microsoft Entra External ID',
    clientId: o.clientId,
    clientSecret: o.clientSecret,
    issuer: entraExternalIdIssuer(o.tenantId),
    authorization: { params: { scope: ['openid', 'profile', 'email', 'offline_access', ...(o.extraScopes ?? [])].join(' ') } },
    profile(p) {
      return {
        id: p.oid ?? p.sub,
        name: p.name ?? null,
        // email はトークン構成で追加したときだけ入る。なければサインイン名（メール形式のことが多い）
        email: p.email ?? (p.preferred_username?.includes('@') ? p.preferred_username : null),
        image: null,
      };
    },
  });
}

/** 環境変数（AUTH_ENTRA_EXTERNAL_ID_ID / _SECRET / _TENANT_ID）から作る。未設定なら null（プロバイダー一覧に入れない）。 */
export function entraExternalIdProviderFromEnv(env: Record<string, string | undefined> = process.env) {
  const { AUTH_ENTRA_EXTERNAL_ID_ID: clientId, AUTH_ENTRA_EXTERNAL_ID_SECRET: clientSecret, AUTH_ENTRA_EXTERNAL_ID_TENANT_ID: tenantId } = env;
  if (!clientId && !clientSecret && !tenantId) return null;
  if (!clientId || !clientSecret || !tenantId) throw new Error('AUTH_ENTRA_EXTERNAL_ID_ID / _SECRET / _TENANT_ID をそろえて設定してください');
  return createEntraExternalIdProvider({ clientId, clientSecret, tenantId });
}
