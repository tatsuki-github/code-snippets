/** Strings shorter than this stay in the extracted text. */
const EMBEDDED_PAYLOAD_MIN_CHARS = 1024;

function isEmbeddedPayload(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < EMBEDDED_PAYLOAD_MIN_CHARS) return false;
  if (/^data:[^;]+;base64,/i.test(trimmed)) return true;
  const compact = trimmed.replace(/\s+/g, '');
  if (compact.length < EMBEDDED_PAYLOAD_MIN_CHARS || compact.length % 4 !== 0) return false;
  return /^[A-Za-z0-9+/]+={0,2}$/.test(compact);
}

function omitEmbeddedPayloads(value: unknown, key: string | undefined, omitted: { count: number }): unknown {
  if (typeof value === 'string') {
    if (!isEmbeddedPayload(value)) return value;
    omitted.count += 1;
    const label = key ? `${key}, ` : '';
    return `[omitted ${label}base64, ${value.length} chars]`;
  }
  if (Array.isArray(value)) {
    return value.map((item) => omitEmbeddedPayloads(item, undefined, omitted));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [childKey, item] of Object.entries(value as Record<string, unknown>)) {
      out[childKey] = omitEmbeddedPayloads(item, childKey, omitted);
    }
    return out;
  }
  return value;
}

/**
 * Pretty-print JSON text and replace long base64 / data-URL strings.
 * Invalid JSON is returned unchanged.
 */
export function cleanseJsonDocumentText(raw: string): { text: string; omittedPayloads: number } {
  try {
    const parsed = JSON.parse(raw);
    const omitted = { count: 0 };
    const cleaned = omitEmbeddedPayloads(parsed, undefined, omitted);
    return {
      text: JSON.stringify(cleaned, null, 2),
      omittedPayloads: omitted.count,
    };
  } catch {
    return { text: raw, omittedPayloads: 0 };
  }
}
