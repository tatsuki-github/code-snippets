/**
 * SAML サインイン後の returnTo 検証。
 * 許可オリジンは {@link ../session.ts} の ALLOWED_ORIGINS / FRONTEND_ORIGIN と一致させる（CORS の getAllowedOrigins とは別経路のため、運用上は同じ値を設定すること）。
 */

export type SamlReturnToContext = {
  allowedOrigins: string[]
  frontendOrigin: string
}

function trimTrailingSlashes(s: string): string {
  return s.replace(/\/+$/, '')
}

function normalizeAllowedOriginEntry(origin: string): string {
  return trimTrailingSlashes(origin.trim())
}

/** 許可リスト用: 有効な http(s) オリジン文字列のみ Set に入れる */
function toOriginSet(allowedOrigins: string[]): Set<string> {
  const set = new Set<string>()
  for (const entry of allowedOrigins) {
    const normalized = normalizeAllowedOriginEntry(entry)
    if (!normalized) continue
    try {
      const u = new URL(normalized)
      if (u.protocol !== 'http:' && u.protocol !== 'https:') continue
      if (u.username || u.password) continue
      if (u.pathname !== '/' && u.pathname !== '') continue
      if (u.search || u.hash) continue
      set.add(u.origin)
    } catch {
      continue
    }
  }
  return set
}

function normalizeFrontendBase(frontendOrigin: string): string | null {
  const n = normalizeAllowedOriginEntry(frontendOrigin)
  if (!n) return null
  try {
    const u = new URL(n)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (u.username || u.password) return null
    return u.origin + '/'
  } catch {
    return null
  }
}

/**
 * SAML コールバック後のリダイレクト先として安全な絶対 URL を返す。
 * 不許可・不正形式のときは null（呼び出し側で FRONTEND_ORIGIN へフォールバック）。
 */
export function resolveSafeSamlReturnTo(
  raw: string | null | undefined,
  ctx: SamlReturnToContext,
): string | null {
  if (raw == null) return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  const allowed = toOriginSet(ctx.allowedOrigins)
  if (allowed.size === 0) return null

  const base = normalizeFrontendBase(ctx.frontendOrigin)
  if (!base) return null

  if (trimmed.startsWith('//')) return null

  if (trimmed.startsWith('/')) {
    if (trimmed.length >= 2 && trimmed[1] === '/') return null
    try {
      const resolved = new URL(trimmed, base)
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null
      if (resolved.username || resolved.password) return null
      if (!allowed.has(resolved.origin)) return null
      return resolved.href
    } catch {
      return null
    }
  }

  try {
    const u = new URL(trimmed)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (u.username || u.password) return null
    if (!allowed.has(u.origin)) return null
    return u.href
  } catch {
    return null
  }
}
