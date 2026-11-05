const MB = 1024 * 1024;

type MediaCap = {
  types: readonly string[];
  field: 'audioData' | 'videoData' | 'documentData';
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
  exclusiveMaxFileSize: boolean;
  limitMessage: string;
};

const MEDIA_CAPS: readonly MediaCap[] = [
  {
    types: ['audioNode'],
    field: 'audioData',
    maxFiles: 10,
    maxFileBytes: 25 * MB,
    maxTotalBytes: 100 * MB,
    exclusiveMaxFileSize: false,
    limitMessage: '音声は最大10件、1件25MB以下、合計100MBです',
  },
  {
    types: ['videoNode'],
    field: 'videoData',
    maxFiles: 1,
    maxFileBytes: 18 * MB,
    maxTotalBytes: 18 * MB,
    exclusiveMaxFileSize: true,
    limitMessage: '動画は1件、18MB未満です（Base64後の送信データが25MB未満）',
  },
  {
    types: ['document'],
    field: 'documentData',
    maxFiles: 16,
    maxFileBytes: 30 * MB,
    maxTotalBytes: 100 * MB,
    exclusiveMaxFileSize: false,
    limitMessage: 'ドキュメントは最大16件、1件30MB以下、合計100MBです',
  },
];

export type MediaInputCapResult =
  | { ok: true }
  | { ok: false; error: 'media_input_limit'; details: string; nodeId?: string };

function estimatePayloadBytes(value: unknown): number {
  if (typeof value !== 'string' || !value) return 0;
  const comma = value.indexOf(',');
  const base64 = comma >= 0 ? value.slice(comma + 1) : value;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.replace(/\s/g, '').length * 3) / 4) - padding);
}

function itemBytes(item: unknown): number {
  if (typeof item === 'string') return estimatePayloadBytes(item);
  if (!item || typeof item !== 'object') return 0;
  const record = item as Record<string, unknown>;
  const payload = record.data ?? record.base64 ?? record.audioData ?? record.videoData ?? record.documentData;
  return typeof payload === 'string' ? estimatePayloadBytes(payload) : 0;
}

function payloadsOf(value: unknown): unknown[] | null {
  if (value == null || value === '') return null;
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value;
  if (typeof value === 'object') return [value];
  return null;
}

function exceeds(size: number, cap: MediaCap): boolean {
  return cap.exclusiveMaxFileSize ? size >= cap.maxFileBytes : size > cap.maxFileBytes;
}

/**
 * Reject audio, video, and document execute payloads that exceed the v1 caps.
 * A string or a one-element array under the size cap still succeeds.
 */
export function validateMediaInputCaps(
  inputData: unknown,
  workflow?: { nodes?: Array<{ id?: string; type?: string }> },
): MediaInputCapResult {
  const rows = Array.isArray(inputData) ? inputData : [];
  const typeById = new Map<string, string>();
  for (const node of workflow?.nodes || []) {
    if (node?.id && node.type) typeById.set(node.id, node.type);
  }

  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const row = raw as Record<string, unknown>;
    const nodeId = typeof row.nodeId === 'string' ? row.nodeId : undefined;
    const type = (typeof row.type === 'string' ? row.type : undefined) || (nodeId ? typeById.get(nodeId) : undefined);
    if (!type) continue;
    const cap = MEDIA_CAPS.find((entry) => entry.types.includes(type));
    if (!cap) continue;
    const payloads = payloadsOf(row[cap.field]);
    if (!payloads) continue;

    if (payloads.length > cap.maxFiles) {
      return {
        ok: false,
        error: 'media_input_limit',
        details: `${cap.limitMessage}（${payloads.length}件）`,
        nodeId,
      };
    }

    let total = 0;
    for (const item of payloads) {
      const size = itemBytes(item);
      total += size;
      if (exceeds(size, cap)) {
        return {
          ok: false,
          error: 'media_input_limit',
          details: `${cap.limitMessage}（1件が上限を超えています）`,
          nodeId,
        };
      }
    }
    if (total > cap.maxTotalBytes) {
      return {
        ok: false,
        error: 'media_input_limit',
        details: `${cap.limitMessage}（合計が上限を超えています）`,
        nodeId,
      };
    }
  }

  return { ok: true };
}
