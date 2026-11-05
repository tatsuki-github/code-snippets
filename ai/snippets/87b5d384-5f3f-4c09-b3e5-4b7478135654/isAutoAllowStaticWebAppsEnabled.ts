/**
 * CORS / CSRF で共通の Static Web Apps 自動許可フラグ。
 * `AUTO_ALLOW_STATIC_WEB_APPS=false` のときのみ無効（未設定・true は有効）。
 */
export function isAutoAllowStaticWebAppsEnabled(): boolean {
  return process.env.AUTO_ALLOW_STATIC_WEB_APPS !== 'false';
}
