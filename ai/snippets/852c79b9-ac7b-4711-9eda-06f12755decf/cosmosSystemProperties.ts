const COSMOS_SYSTEM_KEYS = ['_rid', '_self', '_etag', '_attachments', '_ts'] as const;

/** Cosmos のシステムプロパティを応答から除く。クライアントが使う業務フィールドは残す。 */
export function stripCosmosSystemProperties<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripCosmosSystemProperties(item)) as T;
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const source = value as Record<string, unknown>;
  const stripped: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(source)) {
    if ((COSMOS_SYSTEM_KEYS as readonly string[]).includes(key)) continue;
    stripped[key] = stripCosmosSystemProperties(nested);
  }
  return stripped as T;
}
