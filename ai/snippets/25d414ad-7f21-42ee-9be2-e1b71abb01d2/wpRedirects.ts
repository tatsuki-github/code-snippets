/**
 * WordPress から別の CMS（EmDash など）へ移すときの旧 URL のリダイレクト。WXR の各投稿の link（WordPress 自身が決めた正規 URL）を旧 URL とし、新しい URL へ向ける規則を作り、
 * 規則の検査（自己リダイレクト・重複・連鎖・ループ・移行先が受け付けない形）と、出力（EmDash の seed の redirects・Cloudflare の _redirects・CSV）、
 * 切り替え後の 404 ログからの追加候補の提案までを行う純粋関数。
 * - buildRedirects: 公開済みの投稿・固定ページ・カスタム投稿・カテゴリ/タグ/独自タクソノミーのアーカイブ・投稿者・添付ファイルのページ・フィード・アップロードのファイルを新しい URL へ。
 *   旧 URL と新 URL が同じ（比較は大文字小文字・末尾スラッシュ・%エンコードの違いを無視）なら規則を作らない。クエリ付きの旧 URL（?p=123）はパスだけの規則にできないので queryRules に分けて返す
 * - 日本語など非 ASCII のパスは、ブラウザが送る大文字の %エンコード形と、デコード形の両方を source にする（encoding で変更）
 * - validateRules: EmDash の規則の制約（先頭は単一の /・// で始まらない・.. を含まない・改行なし・type は 301/302/307/308）、重複、自己リダイレクト、連鎖とループ
 * - flattenChains: A→B と B→C を A→C にまとめる
 * - suggestFrom404s: 切り替え後の 404 ログ（パスと件数）から、既存の規則・スラッグの索引で救える候補を件数順に提案
 */
export type RedirectType = 301 | 302 | 307 | 308;
export type RedirectRule = { source: string; destination: string; type: RedirectType; enabled: boolean; groupName: string };
export type SkipReason = { path: string; reason: string };

const ALLOWED_TYPES: readonly number[] = [301, 302, 307, 308];
export const safeDecode = (s: string): string => { try { return decodeURIComponent(s); } catch { return s; } };
const encodeUpper = (path: string): string => path.split('/').map((seg) => encodeURIComponent(safeDecode(seg)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join('/');
/** 比較用の正規形: デコード・小文字・末尾スラッシュなし（ルートは /）。 */
export const normalizeForCompare = (p: string): string => { const d = safeDecode(p).normalize('NFC').toLowerCase().replace(/\/{2,}/g, '/'); return d.length > 1 ? d.replace(/\/+$/, '') : d || '/'; };

/** URL から パス（元の %エンコードのまま）とクエリを取り出す。オリジンの違うもの・解釈できないものは null。origins を渡すとそのオリジンの URL だけ。 */
export function splitUrl(url: string, origins?: readonly string[]): { path: string; query: string } | null {
  let u: URL;
  try { u = new URL(url, 'https://placeholder.invalid'); } catch { return null; }
  const rel = !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(url.trim());
  if (!rel && origins && !origins.some((o) => { try { return new URL(o).origin === u.origin; } catch { return false; } })) return null;
  return { path: u.pathname || '/', query: u.search.replace(/^\?/, '') };
}

export type BuildOptions = {
  /** 旧サイトのオリジン（例 https://example.com）。link がこのオリジンのものだけ扱う。省略は wxr.site.link。 */ origins?: readonly string[];
  /** 投稿タイプごとの新しいパス。null を返すとその投稿は対象外。post / page は必須に近い。 */ targets: Record<string, (item: Item) => string | null>;
  /** タクソノミーごとの新しいアーカイブのパス（スラッグから）。省略したタクソノミーは対象外。 */ termTargets?: Record<string, (slug: string) => string | null>;
  /** アーカイブの旧パスの接頭辞（WordPress の設定）。既定は category / tag。 */ termBases?: Record<string, string>;
  /** 投稿者アーカイブ（/author/ログイン名/）の新しいパス。 */ authorTarget?: (login: string) => string | null;
  /** 添付ファイルのページの扱い: 親の投稿へ（parent、既定）・メディアの URL へ（media。mediaPath が必要）・対象外（skip）。 */ attachments?: 'parent' | 'media' | 'skip';
  mediaPath?: (attachmentUrl: string) => string | null;
  /** フィード（/feed/ など）の新しいパス。 */ feedTarget?: string;
  type?: RedirectType; groupName?: string; encoding?: 'both' | 'encoded' | 'decoded';
  /** 末尾スラッシュあり・なしの両方を source にする（既定 true）。 */ trailingSlashVariants?: boolean;
  /** 公開として扱う status（既定 publish）。 */ statuses?: readonly string[];
};
export type Item = { id: number; type: string; status: string; slug: string; link: string; parentId: number; attachmentUrl: string | null };
export type TermLite = { taxonomy: string; id: number; slug: string; parent: string };
export type Source = { items: readonly Item[]; terms?: readonly TermLite[]; authors?: readonly { login: string }[]; site: { link: string } };

function variants(path: string, enc: 'both' | 'encoded' | 'decoded', slashes: boolean): string[] {
  const p = path.startsWith('/') ? path : `/${path}`;
  const base = new Set<string>();
  const encoded = encodeUpper(p); const decoded = safeDecode(p);
  if (enc !== 'decoded') base.add(encoded);
  if (enc !== 'encoded') base.add(decoded);
  const out = new Set<string>();
  for (const b of base) {
    out.add(b);
    if (slashes && b !== '/') out.add(b.endsWith('/') ? b.slice(0, -1) : `${b}/`);
  }
  return [...out];
}

export function buildRedirects(src: Source, o: BuildOptions): { rules: RedirectRule[]; queryRules: { query: string; path: string; destination: string }[]; skipped: SkipReason[] } {
  const type = o.type ?? 301; if (!ALLOWED_TYPES.includes(type)) throw new RangeError('type must be 301, 302, 307 or 308');
  const groupName = o.groupName ?? 'WordPress migration'; const enc = o.encoding ?? 'both'; const slashes = o.trailingSlashVariants ?? true;
  const origins = o.origins ?? [src.site.link]; const statuses = o.statuses ?? ['publish'];
  const rules: RedirectRule[] = []; const queryRules: { query: string; path: string; destination: string }[] = []; const skipped: SkipReason[] = [];
  const add = (oldPath: string, dest: string, why: string) => {
    if (normalizeForCompare(oldPath) === normalizeForCompare(dest)) { skipped.push({ path: oldPath, reason: `${why}: 旧 URL と新 URL が同じ` }); return; }
    for (const s of variants(oldPath, enc, slashes)) rules.push({ source: s, destination: dest, type, enabled: true, groupName });
  };
  const byId = new Map(src.items.map((i) => [i.id, i]));
  const target = (it: Item): string | null => o.targets[it.type]?.(it) ?? null;
  for (const it of src.items) {
    if (it.type === 'nav_menu_item' || it.type === 'wp_block' || it.type === 'revision' || it.type === 'customize_changeset') continue;
    const label = `${it.type} #${it.id}`;
    if (it.type === 'attachment') {
      if ((o.attachments ?? 'parent') === 'skip') continue;
      const parent = byId.get(it.parentId);
      const dest = (o.attachments ?? 'parent') === 'media' ? (it.attachmentUrl ? o.mediaPath?.(it.attachmentUrl) ?? null : null) : parent && statuses.includes(parent.status) ? target(parent) : null;
      const u = splitUrl(it.link, origins);
      if (!dest || !u || u.query) { skipped.push({ path: it.link, reason: `${label}: 添付ページの移行先がない、または ?attachment_id= 形式` }); continue; }
      add(u.path, dest, label);
      continue;
    }
    if (!statuses.includes(it.status)) continue;
    const dest = target(it);
    if (dest === null) { skipped.push({ path: it.link, reason: `${label}: 移行先の URL が決まらない（targets に ${it.type} がない）` }); continue; }
    const u = splitUrl(it.link, origins);
    if (!u) { skipped.push({ path: it.link, reason: `${label}: 旧サイトのオリジンの URL ではない` }); continue; }
    if (u.query) { queryRules.push({ query: u.query, path: u.path, destination: dest }); continue; }
    add(u.path, dest, label);
    // ?p=ID / ?page_id=ID（WordPress が必ず解決する短縮形）はクエリ付きなのでパスだけの規則にできない
    queryRules.push({ query: it.type === 'page' ? `page_id=${it.id}` : `p=${it.id}`, path: '/', destination: dest });
  }
  // タクソノミーのアーカイブ（階層は親のスラッグを連ねたパス）
  const bases = { category: 'category', post_tag: 'tag', ...(o.termBases ?? {}) };
  const terms = src.terms ?? []; const termByKey = new Map(terms.map((t) => [`${t.taxonomy}:${t.slug}`, t]));
  const chain = (t: TermLite, seen = new Set<string>()): string[] => { const p = t.parent && termByKey.get(`${t.taxonomy}:${t.parent}`); return p && !seen.has(p.slug) ? [...chain(p, seen.add(t.slug)), t.slug] : [t.slug]; };
  for (const t of terms) {
    const make = o.termTargets?.[t.taxonomy]; const base = bases[t.taxonomy as keyof typeof bases] ?? t.taxonomy;
    if (!make) continue;
    const dest = make(t.slug);
    if (!dest) { skipped.push({ path: `/${base}/${t.slug}/`, reason: `${t.taxonomy}:${t.slug} の移行先がない` }); continue; }
    add(`/${base}/${chain(t).map((x) => encodeURIComponent(safeDecode(x))).join('/')}/`, dest, `${t.taxonomy}:${t.slug}`); // WXR のスラッグは %エンコード済みのことがあるので、二重にエンコードしない
  }
  for (const a of src.authors ?? []) { const d = o.authorTarget?.(a.login); if (d) add(`/author/${encodeURIComponent(safeDecode(a.login))}/`, d, `author:${a.login}`); }
  if (o.feedTarget) { for (const p of ['/feed/', '/rss/', '/feed/rss/', '/feed/rss2/', '/feed/atom/']) add(p, o.feedTarget, 'feed'); queryRules.push({ query: 'feed=rss2', path: '/', destination: o.feedTarget }); }
  // アップロードのファイル（同じドメインのまま切り替えるとき、旧 /wp-content/uploads/... を新しいメディアへ）
  if (o.mediaPath) for (const it of src.items) {
    if (it.type !== 'attachment' || !it.attachmentUrl) continue;
    const u = splitUrl(it.attachmentUrl, origins); const dest = o.mediaPath(it.attachmentUrl);
    if (u && dest) add(u.path, dest, `upload #${it.id}`);
  }
  return { rules: dedupe(rules), queryRules, skipped };
}
function dedupe(rules: RedirectRule[]): RedirectRule[] { const seen = new Set<string>(); return rules.filter((r) => (seen.has(r.source) ? false : (seen.add(r.source), true))); }

/** EmDash の規則の制約・重複・自己リダイレクト・連鎖・ループを調べる。問題の一覧（空なら問題なし）。 */
export type RuleIssue = { code: 'invalid_path' | 'invalid_type' | 'duplicate' | 'self' | 'chain' | 'loop'; source: string; message: string };
export function validateRules(rules: readonly RedirectRule[]): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const badPath = (p: string) => !p.startsWith('/') || p.startsWith('//') || /\.\.(\/|$)|\/\.\.|[\r\n\0]|\\/.test(p) || /^\/\s/.test(p);
  const bySource = new Map<string, RedirectRule>();
  for (const r of rules) {
    if (badPath(r.source) || badPath(r.destination)) issues.push({ code: 'invalid_path', source: r.source, message: `パスが不正です: ${JSON.stringify(r.source).slice(0, 80)} → ${JSON.stringify(r.destination).slice(0, 80)}` });
    if (!ALLOWED_TYPES.includes(r.type)) issues.push({ code: 'invalid_type', source: r.source, message: `type は 301/302/307/308 です: ${r.type}` });
    if (r.source === r.destination) issues.push({ code: 'self', source: r.source, message: '自分自身へのリダイレクトです' });
    const prev = bySource.get(r.source);
    if (prev) issues.push({ code: 'duplicate', source: r.source, message: prev.destination === r.destination ? '同じ規則が重複しています' : `同じ source に別の移行先があります: ${prev.destination} / ${r.destination}` });
    else bySource.set(r.source, r);
  }
  const key = (p: string) => normalizeForCompare(p);
  const byKey = new Map([...bySource.values()].map((r) => [key(r.source), r]));
  for (const r of bySource.values()) {
    const seen = new Set<string>([key(r.source)]); let cur = r; let hops = 0;
    for (;;) {
      const next = byKey.get(key(cur.destination));
      if (!next) break;
      hops++;
      if (seen.has(key(next.source))) { issues.push({ code: 'loop', source: r.source, message: `ループしています: ${r.source} → … → ${next.source}` }); break; }
      seen.add(key(next.source)); cur = next;
      if (hops > 20) break;
    }
    if (hops >= 1 && !issues.some((i) => i.source === r.source && i.code === 'loop')) issues.push({ code: 'chain', source: r.source, message: `連鎖しています（${hops + 1} 段）: ${r.source} → ${r.destination}` });
  }
  return issues;
}

/** 連鎖を最終の移行先にまとめる。ループしている規則は除く。 */
export function flattenChains(rules: readonly RedirectRule[]): RedirectRule[] {
  const byKey = new Map(rules.map((r) => [normalizeForCompare(r.source), r]));
  const out: RedirectRule[] = [];
  for (const r of rules) {
    let dest = r.destination; const seen = new Set<string>([normalizeForCompare(r.source)]); let loop = false;
    for (let i = 0; i < 20; i++) { const k = normalizeForCompare(dest); const n = byKey.get(k); if (!n) break; if (seen.has(k)) { loop = true; break; } seen.add(k); dest = n.destination; }
    if (!loop) out.push({ ...r, destination: dest });
  }
  return out;
}

export const toSeedRedirects = (rules: readonly RedirectRule[]) => rules.map(({ source, destination, type, enabled, groupName }) => ({ source, destination, type, enabled, groupName }));
/** Cloudflare の _redirects（source destination status）。: や * を含む source は特殊な意味になるので除く。 */
export function toCloudflareRedirects(rules: readonly RedirectRule[]): { text: string; skipped: SkipReason[] } {
  const skipped: SkipReason[] = []; const lines: string[] = [];
  for (const r of rules) {
    if (/[:*\s]/.test(r.source) || /\s/.test(r.destination)) { skipped.push({ path: r.source, reason: ': * 空白を含む（_redirects では別の意味になる）' }); continue; }
    lines.push(`${r.source} ${r.destination} ${r.type}`);
  }
  return { text: `${lines.join('\n')}\n`, skipped };
}
export function toCsv(rules: readonly RedirectRule[]): string {
  const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return `source,destination,type,group\n${rules.map((r) => [r.source, r.destination, r.type, r.groupName].map((x) => q(String(x))).join(',')).join('\n')}\n`;
}

/** 切り替え後の 404 ログから、救える候補を件数の多い順に。lookup は旧パス→新パスの規則、slugIndex はスラッグ→新パス（任意）。 */
export function suggestFrom404s(entries: readonly { path: string; count: number }[], rules: readonly RedirectRule[], slugIndex?: ReadonlyMap<string, string>): { path: string; count: number; destination: string | null; via: 'rule' | 'slug' | null }[] {
  const byKey = new Map(rules.map((r) => [normalizeForCompare(r.source), r.destination]));
  const slugs = new Map([...(slugIndex ?? [])].map(([s, d]) => [safeDecode(s).normalize('NFC').toLowerCase(), d]));
  return entries.map((e) => {
    const path = splitUrl(e.path)?.path ?? e.path; const key = normalizeForCompare(path);
    const hit = byKey.get(key);
    if (hit) return { path: e.path, count: e.count, destination: hit, via: 'rule' as const };
    const last = key.split('/').filter(Boolean).pop();
    const bySlug = last ? slugs.get(last) : undefined;
    return bySlug ? { path: e.path, count: e.count, destination: bySlug, via: 'slug' as const } : { path: e.path, count: e.count, destination: null, via: null };
  }).sort((a, b) => b.count - a.count);
}

/** 新しい URL のパターン（例 /posts/{slug}）にスラッグを入れる。スラッグは %エンコードを戻さず、そのまま使う。 */
export function urlFromPattern(pattern: string, slug: string): string {
  if (!pattern.startsWith('/') || !pattern.includes('{slug}')) throw new RangeError('pattern must start with / and contain {slug}');
  return pattern.replace('{slug}', slug);
}
