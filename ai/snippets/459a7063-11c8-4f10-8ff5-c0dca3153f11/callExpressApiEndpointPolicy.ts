/**
 * POST /api/callExpressApi のプロキシ先パス・HTTP メソッドの許可判定（純粋関数）。
 * フロントの利用エンドポイントに合わせた allowlist。新規プロキシ先はこことユニットテストを更新すること。
 */

const SINGLE_SEGMENT_ROOTS = new Set([
  'agents',
  'groups',
  'workspaces',
  'users',
  'vectorStores',
  'cosmosDb',
  'containers',
  'agentChat',
  'azureOpenAiGptImageGenerate',
  'exchangeRates',
  'billings',
  'blob',
  'costs',
  'menus',
]);

export function normalizeEndpointPath(endpoint: string): string | null {
  if (typeof endpoint !== 'string') {
    return null;
  }
  const trimmed = endpoint.trim();
  if (!trimmed) {
    return null;
  }
  const withoutLeadSlash = trimmed.replace(/^\/+/, '');
  const pathPart = (withoutLeadSlash.split('?')[0] ?? '').trim();
  if (!pathPart) {
    return null;
  }
  const lower = pathPart.toLowerCase();
  if (lower.includes('%2f') || lower.includes('%5c')) {
    return null;
  }
  if (pathPart.includes('..')) {
    return null;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathPart);
  } catch {
    return null;
  }
  if (decoded.includes('..')) {
    return null;
  }
  const normalized = decoded.replace(/^\/+/, '').replace(/\/+$/, '');
  return normalized.length > 0 ? normalized : null;
}

export function isAllowedHttpMethod(method: string): boolean {
  if (typeof method !== 'string') {
    return false;
  }
  const u = method.trim().toUpperCase();
  return u === 'GET' || u === 'POST' || u === 'PUT' || u === 'DELETE' || u === 'PATCH';
}

export function isCallExpressApiEndpointAllowed(path: string): boolean {
  const parts = path.split('/').filter(Boolean);
  if (parts.length === 0) {
    return false;
  }
  const root = parts[0];

  if (root === 'health' || root === 'invitations') {
    return false;
  }

  if (root === 'files') {
    return parts.length === 1 || (parts.length === 2 && parts[1] === 'batch');
  }

  if (root === 'sessions') {
    return parts.length === 1 || (parts.length === 2 && parts[1] === 'vector-selection');
  }

  if (root === 'vectorStoreFiles') {
    return parts.length === 1 || (parts.length === 2 && parts[1] === 'batch-delete-originals');
  }

  if (root === 'vectorBatch') {
    return parts.length === 2 && parts[1] === 'pending';
  }

  if (root === 'prompt-templates') {
    return parts.length === 1 || parts.length === 2;
  }

  if (root === 'originalVectorStores') {
    if (parts.length === 1) {
      return true;
    }
    if (parts.length === 2) {
      return parts[1] === 'batch-delete-files';
    }
    if (parts.length === 3) {
      return parts[2] === 'duplicate' || parts[2] === 'batchStatuses';
    }
    if (parts.length === 4) {
      return (
        parts[3] === 'failed-jobs' ||
        parts[3] === 'retry-vectorization' ||
        parts[3] === 'batch-statuses'
      );
    }
    return false;
  }

  return parts.length === 1 && SINGLE_SEGMENT_ROOTS.has(root);
}
