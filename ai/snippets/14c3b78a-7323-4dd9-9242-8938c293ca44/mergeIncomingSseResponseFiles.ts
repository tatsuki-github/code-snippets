export type SseResponseFileLike = {
  id?: string;
  name?: string;
  mediaType?: string;
  content?: string;
  blobPath?: string;
  blobContainer?: string;
  containerId?: string;
  agentCoreSessionId?: string;
  remotePath?: string;
  sessionCreatedAt?: number;
  sessionTimeoutSeconds?: number;
};

export type MergedSseResponseFile = {
  id: string;
  name: string;
  mediaType: string;
  content: string;
  blobPath?: string;
  blobContainer?: string;
  containerId?: string;
  agentCoreSessionId?: string;
  remotePath?: string;
  sessionCreatedAt?: number;
  sessionTimeoutSeconds?: number;
};

/** `type` のない `{ responseFiles }` だけを CI Blob 追記イベントとして認める。 */
export function readBareResponseFilesPayload(parsed: unknown): SseResponseFileLike[] | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const record = parsed as Record<string, unknown>;
  if (typeof record.type === 'string' && record.type.length > 0) return null;
  if (!Array.isArray(record.responseFiles) || record.responseFiles.length === 0) return null;
  return record.responseFiles as SseResponseFileLike[];
}

function toMergedFile(f: SseResponseFileLike): MergedSseResponseFile | null {
  if (!f?.id) return null;
  return {
    id: f.id,
    name: f.name || 'artifact',
    mediaType: f.mediaType || '',
    content: '',
    ...(f.blobPath ? { blobPath: f.blobPath } : {}),
    ...(f.blobContainer ? { blobContainer: f.blobContainer } : {}),
    ...(f.containerId ? { containerId: f.containerId } : {}),
    ...(f.agentCoreSessionId ? { agentCoreSessionId: f.agentCoreSessionId } : {}),
    ...(f.remotePath ? { remotePath: f.remotePath } : {}),
    ...(typeof f.sessionCreatedAt === 'number' && Number.isFinite(f.sessionCreatedAt)
      ? { sessionCreatedAt: f.sessionCreatedAt }
      : {}),
    ...(typeof f.sessionTimeoutSeconds === 'number' &&
    Number.isFinite(f.sessionTimeoutSeconds) &&
    f.sessionTimeoutSeconds > 0
      ? { sessionTimeoutSeconds: f.sessionTimeoutSeconds }
      : {}),
  };
}

/**
 * SSE `responseFiles` を現在ターンへ取り込む。
 * 再生成中は旧 `acfile_` を残さず、今回のセッション成果物だけで置換する。
 * 同一セッションのチャンクは sessionCreatedAt が一致する既存ファイルを残して蓄積する。
 */
export function mergeIncomingSseResponseFiles(opts: {
  existing: SseResponseFileLike[] | undefined;
  incoming: SseResponseFileLike[];
  isRegenerate?: boolean;
}): MergedSseResponseFile[] {
  const merged = new Map<string, MergedSseResponseFile>();
  const incomingCreated = new Set(
    opts.incoming
      .map((f) => f.sessionCreatedAt)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0),
  );

  if (!opts.isRegenerate) {
    for (const f of opts.existing || []) {
      const mapped = toMergedFile(f);
      if (mapped) merged.set(mapped.id, mapped);
    }
  } else if (incomingCreated.size > 0) {
    for (const f of opts.existing || []) {
      if (
        typeof f.sessionCreatedAt === 'number' &&
        incomingCreated.has(f.sessionCreatedAt)
      ) {
        const mapped = toMergedFile(f);
        if (mapped) merged.set(mapped.id, mapped);
      }
    }
  }

  for (const f of opts.incoming) {
    const mapped = toMergedFile(f);
    if (!mapped) continue;
    const prev = merged.get(mapped.id);
    merged.set(mapped.id, {
      ...(prev ?? {}),
      ...mapped,
      content: mapped.content || prev?.content || '',
      blobPath: mapped.blobPath || prev?.blobPath,
      blobContainer: mapped.blobContainer || prev?.blobContainer,
      containerId: mapped.containerId || prev?.containerId,
    });
  }
  return Array.from(merged.values());
}
