/**
 * ワークスペース設定の Azure OpenAI endpoint に、検証済みパス断片だけを結合する。
 * ユーザー入力をホスト部分に混ぜないことで SSRF を防ぐ。
 */

const SAFE_PATH_SEGMENT = /^[A-Za-z0-9._~-]+$/;

export type AzureOpenAiUrlBuildResult =
  | { ok: true; href: string }
  | { ok: false; error: string };

export function normalizeAzureOpenAiEndpoint(endpoint: string | undefined | null): string | null {
  if (endpoint == null || typeof endpoint !== 'string') return null;
  const trimmed = endpoint.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    // 末尾スラッシュ付き origin+pathname
    const base = `${u.origin}${u.pathname}`.replace(/\/+$/, '') + '/';
    return base;
  } catch {
    return null;
  }
}

export function assertSafeAzurePathSegment(segment: string | undefined | null, label = 'id'): string {
  if (segment == null || typeof segment !== 'string' || segment.trim() === '') {
    throw new Error(`${label} is required`);
  }
  const trimmed = segment.trim();
  if (!SAFE_PATH_SEGMENT.test(trimmed)) {
    throw new Error(`${label} contains invalid characters`);
  }
  if (trimmed.includes('..')) {
    throw new Error(`${label} is invalid`);
  }
  return trimmed;
}

/**
 * @param endpoint 設定由来の Azure OpenAI ベース URL
 * @param pathSegments origin 以降のパス（例: ['openai','v1','files', fileId, 'content']）
 * @param query クエリ（値は encodeURIComponent される）
 */
export function buildAzureOpenAiUrl(
  endpoint: string | undefined | null,
  pathSegments: string[],
  query?: Record<string, string>,
): AzureOpenAiUrlBuildResult {
  const base = normalizeAzureOpenAiEndpoint(endpoint);
  if (!base) {
    return { ok: false, error: 'Invalid Azure OpenAI endpoint configuration' };
  }

  const safeSegments: string[] = [];
  for (const seg of pathSegments) {
    try {
      safeSegments.push(assertSafeAzurePathSegment(seg, 'path segment'));
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? e.message : 'Invalid path segment',
      };
    }
  }

  const path = safeSegments.join('/');
  const url = new URL(path, base);
  // ホストが base からずれないこと（相対パス逸脱防止）
  const baseUrl = new URL(base);
  if (url.origin !== baseUrl.origin) {
    return { ok: false, error: 'URL origin mismatch' };
  }

  if (query) {
    for (const [k, v] of Object.entries(query)) {
      url.searchParams.set(k, v);
    }
  }

  return { ok: true, href: url.href };
}

export function mustBuildAzureOpenAiUrl(
  endpoint: string | undefined | null,
  pathSegments: string[],
  query?: Record<string, string>,
): string {
  const result = buildAzureOpenAiUrl(endpoint, pathSegments, query);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.href;
}
