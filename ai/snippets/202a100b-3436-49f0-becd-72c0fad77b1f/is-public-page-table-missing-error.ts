/** Supabase PostgREST が `PublicPage` をスキーマに持たないとき（未マイグレーション等）のエラーか */
export function isPublicPageTableMissingFromSupabaseError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (!msg.includes("PublicPage")) return false;
  return msg.includes("schema cache");
}
