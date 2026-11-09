/**
 * WordPress の post_name（スラッグ）を移行先のスラッグに整える。日本語のスラッグは WordPress の書き出し（WXR）では %e6%97%a5… のように %エンコードされて入っているため、
 * デコードして NFC に正規化し、URL として問題のある文字（空白・/ ? # % & = +）を - にする。空なら `${type}-${id}`。
 * 移行先がコレクション内でスラッグを一意に扱う場合に備えて、同じコレクションで重複したらサフィックスを付ける（階層のある固定ページは親のスラッグを先頭に付ける）。
 * - cleanSlug: 1 件の整形（ASCII の英字は小文字。日本語などはそのまま）
 * - planSlugs: 全件の計画（変更の理由つき）。id の小さい順に先に確保する
 */
export type SlugInput = { id: number; type: string; slug: string; parentId: number };
export type SlugChange = 'decoded' | 'sanitized' | 'empty' | 'parent_prefix' | 'duplicate';
export type SlugPlan = { id: number; type: string; collection: string; original: string; slug: string; changes: SlugChange[] };
const MAX_LEN = 200;
const decodeOnce = (s: string): string => { try { return decodeURIComponent(s); } catch { return s; } };

export function cleanSlug(raw: string, maxLen = MAX_LEN): { slug: string; changes: SlugChange[] } {
  const changes: SlugChange[] = [];
  let s = raw.trim();
  const dec = /%[0-9a-f]{2}/i.test(s) ? decodeOnce(s) : s;
  if (dec !== s) { changes.push('decoded'); s = dec; }
  const cleaned = Array.from(s.normalize('NFC')).map((c) => (/[\s/\\?#%&=+]/.test(c) || /[\u0000-\u001f\u007f]/.test(c) ? '-' : /[A-Z]/.test(c) ? c.toLowerCase() : c)).join('').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '');
  if (cleaned !== s.normalize('NFC')) changes.push('sanitized'); // 小文字化・不正な文字の置き換え・NFC 化のいずれか
  return { slug: Array.from(cleaned).slice(0, maxLen).join(''), changes };
}

/**
 * collectionOf は投稿タイプからコレクションのスラッグ（対象外は null）。existing は移行先にすでにあるスラッグ（コレクションごと）。
 */
export function planSlugs(items: readonly SlugInput[], collectionOf: (type: string) => string | null, o: { existing?: ReadonlyMap<string, ReadonlySet<string>>; maxLen?: number } = {}): SlugPlan[] {
  const taken = new Map<string, Set<string>>();
  const used = (c: string) => taken.get(c) ?? taken.set(c, new Set(o.existing?.get(c) ?? [])).get(c)!;
  const byId = new Map(items.map((i) => [i.id, i]));
  const plans = new Map<number, SlugPlan>();
  const parentSlug = (i: SlugInput): string | null => { const p = byId.get(i.parentId); return p ? plans.get(p.id)?.slug ?? cleanSlug(p.slug).slug : null; };
  for (const it of [...items].sort((a, b) => a.id - b.id)) {
    const collection = collectionOf(it.type); if (!collection) continue;
    let { slug, changes } = cleanSlug(it.slug, o.maxLen);
    if (!slug) { slug = `${it.type}-${it.id}`; changes = [...changes, 'empty']; }
    const set = used(collection);
    if (set.has(slug)) {
      const ps = it.type === 'page' ? parentSlug(it) : null;
      if (ps && !set.has(`${ps}-${slug}`)) { slug = `${ps}-${slug}`; changes = [...changes, 'parent_prefix']; }
      else { let n = 2; while (set.has(`${slug}-${n}`)) n++; slug = `${slug}-${n}`; changes = [...changes, 'duplicate']; }
    }
    set.add(slug);
    plans.set(it.id, { id: it.id, type: it.type, collection, original: it.slug, slug, changes });
  }
  return items.map((i) => plans.get(i.id)).filter((p): p is SlugPlan => !!p);
}
