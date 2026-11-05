/**
 * ベクトル化ジョブ／バッチステータス削除時の ID 照合（純粋関数）。
 */

export type VectorArtifactRecord = {
  fileId?: string;
  id?: string;
  jobId?: string;
};

export function uniqueNonEmptyIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of ids) {
    const id = typeof raw === 'string' ? raw.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}

export function artifactRecordMatchesCandidates(
  record: VectorArtifactRecord,
  candidateIds: readonly string[],
): boolean {
  const candidates = new Set(uniqueNonEmptyIds(candidateIds));
  if (candidates.size === 0) return false;
  if (record.id && candidates.has(record.id)) return true;
  if (record.fileId && candidates.has(record.fileId)) return true;
  if (record.jobId && candidates.has(record.jobId)) return true;
  return false;
}
