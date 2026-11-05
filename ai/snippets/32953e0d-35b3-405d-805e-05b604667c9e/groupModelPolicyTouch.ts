/**
 * グループのモデル許可ポリシー（allowlist / denylist）に触れる body かを判定する。
 * POST/PUT で owner/admin 以外が書き換えられないようにする。
 */
export function bodyTouchesGroupModelPolicy(body: {
  restrictedModels?: unknown;
  Chatbot_Options?: unknown;
} | null | undefined): boolean {
  if (!body || typeof body !== 'object') return false;
  if ('restrictedModels' in body) return true;
  const options = body.Chatbot_Options;
  if (options == null || typeof options !== 'object') return false;
  return 'allowedModels' in options || 'restrictedModels' in options;
}
