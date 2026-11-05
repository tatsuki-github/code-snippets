export interface JwwSidecarImage {
  filename: string;
  imageData: string;
}

/** Azure GPT-4o accepts 10 images per request. */
export const JWW_REQUEST_MAX_IMAGES = 10;
/** Stay under Nova's 25 MB inline payload. */
export const JWW_REQUEST_MAX_BASE64_CHARS = 20 * 1024 * 1024;

type GraphNode = {
  id: string;
  type?: string | null;
  data?: { jwwImages?: unknown };
};

type GraphEdge = {
  source: string;
  target: string;
  targetHandle?: string | null;
};

function handleKind(targetHandle: string | null | undefined): string {
  return targetHandle?.split('_')[2] || '';
}

function imagesFromNode(node: GraphNode | undefined): JwwSidecarImage[] {
  if (!node || node.type !== 'documentExtractor') return [];
  const raw = node.data?.jwwImages;
  if (!Array.isArray(raw)) return [];
  const images: JwwSidecarImage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as { filename?: unknown; imageData?: unknown };
    if (typeof record.imageData !== 'string' || !record.imageData.trim()) continue;
    images.push({
      filename: typeof record.filename === 'string' && record.filename.trim()
        ? record.filename
        : 'drawing.jww',
      imageData: record.imageData,
    });
  }
  return images;
}

function base64Length(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  return comma >= 0 ? dataUrl.length - comma - 1 : dataUrl.length;
}

/** Append JWW renders after wired images, stopping at the shared request caps. */
export function appendJwwSidecarImages<T extends JwwSidecarImage>(existing: T[], extra: JwwSidecarImage[]): T[] {
  const merged: T[] = [...existing];
  const seen = new Set(existing.map((item) => item.imageData));
  let total = existing.reduce((sum, item) => sum + base64Length(item.imageData), 0);
  for (const item of extra) {
    if (seen.has(item.imageData)) continue;
    if (merged.length >= JWW_REQUEST_MAX_IMAGES) break;
    const next = base64Length(item.imageData);
    if (total + next > JWW_REQUEST_MAX_BASE64_CHARS) break;
    seen.add(item.imageData);
    total += next;
    merged.push(item as T);
  }
  return merged;
}

/**
 * PNGs from a document extractor wired to either LLM text handle,
 * or from extractors wired into a prompt template on those handles.
 */
export function collectJwwImagesForLlm(
  nodes: GraphNode[],
  edges: GraphEdge[],
  llmId: string,
): JwwSidecarImage[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const collected: JwwSidecarImage[] = [];
  const textEdges = edges.filter((edge) => {
    if (edge.target !== llmId) return false;
    const kind = handleKind(edge.targetHandle);
    return kind === 'prompt' || kind === 'system';
  });

  for (const edge of textEdges) {
    const source = byId.get(edge.source);
    if (!source) continue;
    if (source.type === 'documentExtractor') {
      collected.push(...imagesFromNode(source));
      continue;
    }
    if (source.type !== 'promptTemplate') continue;
    for (const inner of edges) {
      if (inner.target !== source.id) continue;
      collected.push(...imagesFromNode(byId.get(inner.source)));
    }
  }
  return collected;
}
