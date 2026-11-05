/** 郵便番号の正規化・検証と住所検索（zipcloud API。fetch は差し替え可能）。 */
export function normalizePostalCode(input: string): string {
  return input.normalize('NFKC').replace(/[〒\s\-‐‑‒–—―ー－]/g, '');
}
export const isValidPostalCode = (input: string) => /^\d{7}$/.test(normalizePostalCode(input));
export function formatPostalCode(input: string): string {
  const n = normalizePostalCode(input);
  if (!/^\d{7}$/.test(n)) throw new RangeError('postal code must be 7 digits');
  return `${n.slice(0, 3)}-${n.slice(3)}`;
}

export type Address = { postalCode: string; prefecture: string; city: string; town: string; prefectureKana: string; cityKana: string; townKana: string };
type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/**
 * 郵便番号から住所候補を返す（複数町域に跨る番号は複数件）。見つからなければ空配列。
 * 外部 API 障害時は例外。業務画面では「手入力にフォールバックできる」作りにすること。
 */
export async function lookupAddress(postalCode: string, options: { fetchImpl?: Fetch; timeoutMs?: number; endpoint?: string } = {}): Promise<Address[]> {
  const code = normalizePostalCode(postalCode);
  if (!/^\d{7}$/.test(code)) throw new RangeError('postal code must be 7 digits');
  const f = (options.fetchImpl ?? (fetch as unknown as Fetch));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), options.timeoutMs ?? 5000);
  try {
    const res = await f(`${options.endpoint ?? 'https://zipcloud.ibsnet.co.jp/api/search'}?zipcode=${code}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`address lookup failed: HTTP ${res.status}`);
    const body = (await res.json()) as { status?: number; message?: string | null; results?: Record<string, string>[] | null };
    if (body.status !== 200) throw new Error(`address lookup failed: ${body.message ?? body.status}`);
    return (body.results ?? []).map((r) => ({
      postalCode: formatPostalCode(r.zipcode ?? code),
      prefecture: r.address1 ?? '',
      city: r.address2 ?? '',
      town: r.address3 ?? '',
      prefectureKana: r.kana1 ?? '',
      cityKana: r.kana2 ?? '',
      townKana: r.kana3 ?? '',
    }));
  } finally {
    clearTimeout(timer);
  }
}
