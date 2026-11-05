/** Supabase PostgREST が `PrivatePage` をスキーマに持たないとき（未マイグレーション等）のエラーか */
export function isPrivatePageTableMissingFromSupabaseError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (!msg.includes("PrivatePage")) return false;
  return msg.includes("schema cache");
}
