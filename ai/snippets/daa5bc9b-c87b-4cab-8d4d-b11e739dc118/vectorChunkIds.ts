/** Parse fileId from vs: chunk ids (`vs:{vsId}:{fileId}:file:{n}` or retrieval). */
export function fileIdFromChunkId(chunkId: string): string | null {
  const parts = chunkId.trim().split(':');
  if (parts[0] !== 'vs' || parts.length < 5) return null;
  const fileId = parts[2]?.trim();
  return fileId || null;
}

export function fileIdsFromChunkIds(
  chunkIds: readonly string[] | undefined,
): string[] {
  const out = new Set<string>();
  for (const chunkId of chunkIds ?? []) {
    const fileId = fileIdFromChunkId(chunkId);
    if (fileId) out.add(fileId);
  }
  return [...out].sort((a, b) => a.localeCompare(b, 'ja'));
}

