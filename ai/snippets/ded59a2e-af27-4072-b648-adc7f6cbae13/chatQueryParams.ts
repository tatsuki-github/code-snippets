/** Canonical chat query key order (path 化後は UI 状態のみ). */
export const CHAT_QUERY_PARAM_ORDER = [
  'selectedMenu',
  'agentId',
  'openAgentDialog',
] as const;

/** @deprecated パス移行用。legacy URL 互換でのみ使用 */
export const LEGACY_CHAT_PATH_QUERY_PARAM_ORDER = [
  'workspaceId',
  'groupId',
  'sessionId',
  ...CHAT_QUERY_PARAM_ORDER,
] as const;

export type ChatQueryParamKey = (typeof CHAT_QUERY_PARAM_ORDER)[number];

export type ChatQueryParamsInput = Partial<Record<string, string | null | undefined>>;

function isPresent(value: string | null | undefined): value is string {
  return value != null && value !== '';
}

function paramsToRecord(params: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  params.forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

/** Serialize chat query params in canonical key order; unknown keys appended alphabetically. */
export function serializeChatSearchParams(
  params: URLSearchParams | ChatQueryParamsInput,
): string {
  const record = params instanceof URLSearchParams ? paramsToRecord(params) : { ...params };
  const ordered = new URLSearchParams();
  const knownKeys = new Set<string>(CHAT_QUERY_PARAM_ORDER);

  for (const key of CHAT_QUERY_PARAM_ORDER) {
    const value = record[key];
    if (isPresent(value)) {
      ordered.set(key, value);
    }
  }

  const unknownKeys = Object.keys(record)
    .filter((key) => !knownKeys.has(key))
    .sort();

  for (const key of unknownKeys) {
    const value = record[key];
    if (isPresent(value)) {
      ordered.set(key, value);
    }
  }

  return ordered.toString();
}

/** Build URLSearchParams with canonical insertion order. */
export function buildChatSearchParams(input: ChatQueryParamsInput): URLSearchParams {
  const serialized = serializeChatSearchParams(input);
  return new URLSearchParams(serialized);
}
