/**
 * Data API 用の公開クレデンシャル（NEXT_PUBLIC_* のみ）。
 * Publishable キーは従来の anon JWT と同様に PostgREST で使う。
 */
export function getSupabasePublicCredentials(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL と、NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY（または NEXT_PUBLIC_SUPABASE_ANON_KEY）を設定してください",
    );
  }
  return { url, key };
}
