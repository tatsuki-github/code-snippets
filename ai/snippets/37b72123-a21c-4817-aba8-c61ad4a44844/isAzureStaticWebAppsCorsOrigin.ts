/**
 * Azure Static Web Apps の既定ホスト（`*.azurestaticapps.net`）向け CORS 一括許可。
 *
 * 任意テナントの SWA オリジンも許可するため、悪意ある第三者サイトを SWA としてデプロイした場合に
 * ブラウザ経由で API を呼べる余地が残る（特にクッキー認証併用時は CSRF 系の検討が必要）。
 * 無効化は `AUTO_ALLOW_STATIC_WEB_APPS=false`（config 側）で行う。
 */

const normalizeOriginForParse = (value: string): string => value.trim().replace(/\/+$/, '');

/**
 * @param origin — `Origin` ヘッダ相当（例: `https://app-name.azurestaticapps.net`）
 */
export function isAzureStaticWebAppsCorsOrigin(origin: string): boolean {
  const normalized = normalizeOriginForParse(origin);
  if (!normalized) return false;

  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return false;
  }

  if (url.protocol !== 'https:') return false;

  const host = url.hostname.toLowerCase();
  return host === 'azurestaticapps.net' || host.endsWith('.azurestaticapps.net');
}
