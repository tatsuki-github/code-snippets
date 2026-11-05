/** 公開ページ `/pub/[slug]` のブロック別ソート用クエリ（`b0_sort` 等） */

export function singleSearchParam(v: string | string[] | undefined): string | undefined {
  if (v === undefined) return undefined;
  // 同名クエリが重複した場合は末尾（最新）を優先する
  return Array.isArray(v) ? v[v.length - 1] : v;
}

export function recordToURLSearchParams(raw: Record<string, string | string[] | undefined>): URLSearchParams {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined || v === "") continue;
    if (Array.isArray(v)) {
      for (const x of v) {
        if (x) sp.append(k, x);
      }
    } else {
      sp.set(k, v);
    }
  }
  return sp;
}

export function buildPubBlockSortHref(
  slug: string,
  raw: Record<string, string | string[] | undefined>,
  blockIndex: number,
  sort: string,
  order: "asc" | "desc",
  basePath = "/pub",
): string {
  const sp = recordToURLSearchParams(raw);
  sp.set(`b${blockIndex}_sort`, sort);
  sp.set(`b${blockIndex}_order`, order);
  return `${basePath}/${slug}?${sp.toString()}`;
}

/** ブロック検索フォーム用: `b*_sort` / `b*_order` / `b*_q` を hidden 化 */
export function pubBlockHiddenParamEntries(
  raw: Record<string, string | string[] | undefined>,
  options?: { omitName?: string },
): { name: string; value: string }[] {
  const out: { name: string; value: string }[] = [];
  for (const [k, v] of Object.entries(raw)) {
    if (!/^b\d+_(sort|order|q)$/.test(k)) continue;
    if (options?.omitName && k === options.omitName) continue;
    const s = singleSearchParam(v);
    if (s) out.push({ name: k, value: s });
  }
  return out;
}

/** 指定ブロックの検索語 `b{index}_q` だけを除去した URL */
export function buildPubBlockClearSearchHref(
  slug: string,
  raw: Record<string, string | string[] | undefined>,
  blockIndex: number,
  basePath = "/pub",
): string {
  const sp = recordToURLSearchParams(raw);
  sp.delete(`b${blockIndex}_q`);
  const query = sp.toString();
  return query ? `${basePath}/${slug}?${query}` : `${basePath}/${slug}`;
}
