const EMBEDDED_PAYLOAD_MIN_CHARS = 1024;
const LOG_TEXT_MAX_CHARS = 2000;

function isEmbeddedPayload(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < EMBEDDED_PAYLOAD_MIN_CHARS) return false;
  if (/^data:[^;]+;base64,/i.test(trimmed)) return true;
  const compact = trimmed.replace(/\s+/g, '');
  if (compact.length < EMBEDDED_PAYLOAD_MIN_CHARS || compact.length % 4 !== 0) return false;
  return /^[A-Za-z0-9+/]+={0,2}$/.test(compact);
}

/** Copy a value for log display, replacing file payloads and clipping long text. */
export function redactForLogDisplay(value: unknown, key?: string): unknown {
  if (typeof value === 'string') {
    if (isEmbeddedPayload(value)) {
      const label = key ? `${key}, ` : '';
      return `[omitted ${label}base64, ${value.length} chars]`;
    }
    if (value.length > LOG_TEXT_MAX_CHARS) {
      return `${value.slice(0, LOG_TEXT_MAX_CHARS)}… [${value.length} chars]`;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactForLogDisplay(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [childKey, item] of Object.entries(value as Record<string, unknown>)) {
      out[childKey] = redactForLogDisplay(item, childKey);
    }
    return out;
  }
  return value;
}
