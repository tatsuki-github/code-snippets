import { parseWxr, rewriteWxrContent, type Wxr, type WxrItem } from './lib/wxrParse';
import { auditWxr, type Audit } from './lib/wpMigrationAudit';
import { buildRedirects, flattenChains, urlFromPattern, validateRules, type RedirectRule, type RuleIssue, type SkipReason } from './lib/wpRedirects';
import { buildLinkMap, expandShortcodes, rewriteInternalLinks } from './lib/wpContent';
import { cleanSlug, planSlugs, type SlugPlan } from './lib/wpSlugs';
import { buildPatch, type FieldMapEntry, type FieldType, type Patch } from './lib/wpEmdashPatch';
import { compareInventories, wpStatusToEmdash, type Diff, type Entry } from './lib/inventoryDiff';

/** 移行の設定。移行先の実際の構成(コレクション・URL のパターン・フィールド)に合わせて書く。schema_list_collections の urlPattern がそのまま使える。 */
export type Config = {
  oldOrigin: string; newOrigin?: string; siteName?: string;
  /** WordPress の投稿タイプ → 移行先のコレクション。ここに無い投稿タイプ(添付・メニュー・再利用ブロックなど)は記事として扱わない。 */
  collections: Record<string, string>;
  /** コレクション → 新しい URL のパターン({slug} を含む)。 */
  urlPatterns: Record<string, string>;
  fieldMap?: Record<string, Record<string, FieldMapEntry>>; fieldTypes?: Record<string, Record<string, FieldType>>;
  /** WordPress の添付 ID → 移行先のメディアの値(メディアを取り込んだ後に作る)。 */ mediaMap?: Record<number, unknown>;
  /** WordPress のログイン名 → 移行先の byline ID。 */ bylines?: Record<string, string>;
  /** タクソノミーごとの新しいアーカイブのパス({slug})。省略したタクソノミーのリダイレクトは作らない。 */ termPatterns?: Record<string, string>;
  feedPath?: string; now?: string;
};

export type PatchRecord = { wpId: number; collection: string; /** 取り込み後の記事を探すスラッグ(元の post_name と整えた後の両方)。 */ lookup: string[]; patch: Patch };
export type Plan = {
  wxr: Wxr; audit: Audit; slugs: SlugPlan[];
  redirects: { rules: RedirectRule[]; flat: RedirectRule[]; queryRules: { query: string; path: string; destination: string }[]; skipped: SkipReason[]; issues: RuleIssue[] };
  content: { xml: string; replaced: number; unknownShortcodes: Record<string, number>; leftShortcodes: Record<string, number>; links: { changed: number; unresolved: string[] } };
  patches: PatchRecord[];
};

export function readSite(xml: string): Wxr { return parseWxr(xml); }

export function plan(xml: string, cfg: Config): Plan {
  const wxr = parseWxr(xml);
  const now = cfg.now ? new Date(cfg.now) : new Date();
  const audit = auditWxr(wxr, { now });
  const colOf = (type: string) => cfg.collections[type] ?? null;
  const slugs = planSlugs(wxr.items.map((i) => ({ id: i.id, type: i.type, slug: i.slug, parentId: i.parentId })), colOf);
  const slugOf = new Map(slugs.map((s) => [s.id, s]));
  const newPath = (i: { id: number; type: string }): string | null => { const c = colOf(i.type); const s = slugOf.get(i.id); const pat = c && cfg.urlPatterns[c]; return c && s && pat ? urlFromPattern(pat, s.slug) : null; };

  // 1. リダイレクト
  const termTargets = Object.fromEntries(Object.entries(cfg.termPatterns ?? {}).map(([tax, pat]) => [tax, (slug: string) => urlFromPattern(pat, cleanSlug(slug).slug)]));
  const built = buildRedirects({ items: wxr.items, terms: wxr.terms, authors: wxr.authors, site: { link: cfg.oldOrigin } }, {
    origins: [cfg.oldOrigin], targets: Object.fromEntries(Object.keys(cfg.collections).map((t) => [t, (i: { id: number; type: string }) => newPath(i)])),
    termTargets, feedTarget: cfg.feedPath, attachments: 'parent',
  });
  const issues = validateRules(built.rules);
  const redirects = { rules: built.rules, flat: flattenChains(built.rules), queryRules: built.queryRules, skipped: built.skipped, issues };

  // 2. 本文の前処理(ショートコードの展開 → 内部リンクの書き換え)。変わった本文だけ差し替えた WXR を作る
  const mediaUrl = (id: number) => wxr.items.find((i) => i.id === id && i.type === 'attachment')?.attachmentUrl ?? null;
  const linkMap = buildLinkMap(wxr.items, newPath, [cfg.oldOrigin]);
  const repl = new Map<number, string>(); const unknown: Record<string, number> = {}; const left: Record<string, number> = {}; let changedLinks = 0; const unresolved: string[] = [];
  for (const it of wxr.items) {
    if (!colOf(it.type) || !it.content) continue;
    const ex = expandShortcodes(it.content, { context: { mediaUrl } });
    for (const [k, n] of Object.entries(ex.unknown)) unknown[k] = (unknown[k] ?? 0) + n;
    for (const [k, n] of Object.entries(ex.left)) left[k] = (left[k] ?? 0) + n;
    const rw = rewriteInternalLinks(ex.text, linkMap);
    changedLinks += rw.report.changed; unresolved.push(...rw.report.unresolved);
    if (rw.html !== it.content) repl.set(it.id, rw.html);
  }
  const prepared = rewriteWxrContent(xml, repl);

  // 3. 取り込み後の補完
  const patches: PatchRecord[] = [];
  for (const it of wxr.items) {
    const col = colOf(it.type); const sp = slugOf.get(it.id);
    if (!col || !sp) continue;
    const patch = buildPatch(it, {
      slug: sp.slug, fieldMap: cfg.fieldMap?.[col], fieldTypes: cfg.fieldTypes?.[col], mediaMap: (id) => cfg.mediaMap?.[id] ?? null,
      seo: true, siteName: cfg.siteName, origins: cfg.newOrigin ? { old: cfg.oldOrigin, next: cfg.newOrigin } : undefined, bylineOf: (l) => cfg.bylines?.[l] ?? null,
    });
    patches.push({ wpId: it.id, collection: col, lookup: [...new Set([it.slug, sp.slug])].filter(Boolean), patch });
  }
  return { wxr, audit, slugs, redirects, content: { xml: prepared.xml, replaced: prepared.replaced, unknownShortcodes: unknown, leftShortcodes: left, links: { changed: changedLinks, unresolved } }, patches };
}

/** 移行元の記事の一覧(突き合わせ用)。ステータスは取り込みの対応表で移行先の表現に直す。 */
export function sourceInventory(wxr: Wxr, cfg: Config, now = new Date()): Entry[] {
  const slugOf = new Map(planSlugs(wxr.items.map((i) => ({ id: i.id, type: i.type, slug: i.slug, parentId: i.parentId })), (t) => cfg.collections[t] ?? null).map((s) => [s.id, s]));
  return wxr.items.flatMap((i: WxrItem) => {
    const c = cfg.collections[i.type]; const s = slugOf.get(i.id);
    if (!c || !s || i.status === 'auto-draft' || i.status === 'trash') return [];
    return [{ group: c, slug: s.slug, status: wpStatusToEmdash(i.status, i.dateGmt, now), date: i.dateGmt, title: i.title }];
  });
}
export function verify(wxr: Wxr, target: Entry[], cfg: Config, now = new Date()): Diff { return compareInventories(sourceInventory(wxr, cfg, now), target); }
