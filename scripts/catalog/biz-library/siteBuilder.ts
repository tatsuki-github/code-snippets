/**
 * サイトの内容（会社概要・店舗・サービス・ポートフォリオ・ブログなど）のデータから、公開できる多ページの静的サイト一式を作る。
 * 返すのは「パス → 中身」の対応表（各ページの HTML・assets/site.css・sitemap.xml・robots.txt・feed.xml・404.html・_headers）。
 * ファイルへ書き出すのは利用先（writeSite の例は siteBuilder.example.ts）。Cloudflare Pages / Netlify / GitHub Pages / S3 などにそのまま置ける。
 *
 * - ページは「区画（section）」の並びで作る: hero / features / steps / pricing / testimonials / faq / stats / gallery / team / timeline / table / text / cta / access / contact / posts。
 *   依頼に合わせて、区画の組み合わせとテーマ（preset と accent）だけを変える。
 * - JavaScript を使わない。文章はすべてエスケープし、リンク先・画像は許可する形式だけを受け付ける。
 * - 見出しの階層（ページに h1 は 1 つ）・スキップリンク・現在ページの表示・canonical・OGP・構造化データ（WebSite / BreadcrumbList / FAQPage / BlogPosting）を出す。
 * - 内部リンクの切れ（存在しないページ・ページ内のアンカー）と、題名・説明文の長さは warnings で返す。
 * 画像の最適化・アクセス解析・フォームの受信処理・検索機能・多言語の切り替えは含まない（利用先で用意する）。
 */
export type Link = { label: string; href: string };
export type Image = { src: string; alt: string; width?: number; height?: number };
export type Cta = Link;

export type Section =
  | { type: 'hero'; id?: string; heading: string; lead?: string; cta?: Cta; secondaryCta?: Cta; note?: string; image?: Image }
  | { type: 'features'; id?: string; heading: string; lead?: string; items: readonly { title: string; body: string; icon?: string; href?: string }[] }
  | { type: 'steps'; id?: string; heading: string; lead?: string; items: readonly { title: string; body: string }[] }
  | { type: 'pricing'; id?: string; heading: string; lead?: string; note?: string; plans: readonly { name: string; price: string; period?: string; description?: string; features: readonly string[]; cta?: Cta; highlighted?: boolean }[] }
  | { type: 'testimonials'; id?: string; heading: string; items: readonly { quote: string; name: string; role?: string }[] }
  | { type: 'faq'; id?: string; heading: string; items: readonly { question: string; answer: string }[] }
  | { type: 'stats'; id?: string; heading?: string; items: readonly { value: string; label: string }[] }
  | { type: 'gallery'; id?: string; heading: string; lead?: string; items: readonly (Image & { caption?: string })[] }
  | { type: 'team'; id?: string; heading: string; lead?: string; items: readonly { name: string; role?: string; bio?: string; image?: Image }[] }
  | { type: 'timeline'; id?: string; heading: string; items: readonly { label: string; body: string }[] }
  /** 会社概要・メニュー・料金表・仕様表など。columns を省くと「項目 | 内容」の 2 列で、左の列を見出しにする。 */
  | { type: 'table'; id?: string; heading: string; lead?: string; columns?: readonly string[]; rows: readonly (readonly string[])[] }
  /** 本文（簡易 Markdown: 見出し・段落・箇条書き・引用・コード・強調・リンク・画像）。 */
  | { type: 'text'; id?: string; heading?: string; body: string }
  | { type: 'cta'; id?: string; heading: string; body?: string; cta: Cta }
  | { type: 'access'; id?: string; heading: string; address?: string; hours?: readonly { label: string; value: string }[]; tel?: string; email?: string; mapUrl?: string; note?: string }
  | { type: 'contact'; id?: string; heading: string; lead?: string; action: string; submitLabel?: string; fields?: readonly { name: string; label: string; type?: 'text' | 'email' | 'tel' | 'textarea'; required?: boolean }[]; privacyHref?: string }
  /** 新しい順のブログ記事の一覧。limit 件まで（既定 5）。 */
  | { type: 'posts'; id?: string; heading: string; limit?: number; moreLabel?: string };

export type Page = {
  /** 公開パス。'/' か、'/about/' のように小文字の英数字とハイフンを / で囲んだ形。 */
  path: string;
  title: string;
  /** 検索結果に出る説明（70〜120 文字が目安）。 */
  description: string;
  sections: readonly Section[];
  /** 先頭が hero でないときの h1（省略時は title）。 */
  heading?: string;
  /** 更新日（YYYY-MM-DD）。sitemap の lastmod になる。 */
  updated?: string;
  /** 検索結果に出さない（sitemap から外し、noindex を付ける）。 */
  noindex?: boolean;
  ogImage?: string;
};
export type Post = { slug: string; title: string; date: string; description: string; /** 簡易 Markdown。 */ body: string; image?: Image; tags?: readonly string[] };
export type ThemePreset = 'corporate' | 'warm' | 'clinic' | 'creative' | 'minimal';
export type SiteConfig = {
  lang?: string;
  name: string;
  /** 公開する URL（https://example.com）。canonical・sitemap・OGP の基準。 */
  baseUrl: string;
  description: string;
  theme?: { preset?: ThemePreset; /** #rrggbb。白い文字とのコントラスト 4.5 以上。 */ accent?: string; font?: 'sans' | 'serif' };
  /** ヘッダーのメニュー。 */
  nav: readonly Link[];
  /** ヘッダー右のボタン。 */
  headerCta?: Cta;
  pages: readonly Page[];
  posts?: readonly Post[];
  /** 記事一覧のパス（既定 /blog/）。 */
  blogPath?: string;
  footer?: { company: string; /** © の後ろに付ける年（省略時は付けない。実行日で出力が変わらないようにするため）。 */ year?: number | string; note?: string; links?: readonly Link[] };
  /** タブのアイコンに使う絵文字か 1 文字（省略時は name の先頭 1 文字）。 */
  icon?: string;
  /** 共有時の既定の画像（https）。 */
  ogImage?: string;
  /** 運営者の構造化データ。type は schema.org の型名（Organization / LocalBusiness / Restaurant など）。 */
  organization?: { type?: string; telephone?: string; email?: string; address?: string; logo?: string; sameAs?: readonly string[] };
};
export type SiteBuild = { files: Record<string, string>; warnings: string[]; urls: string[] };
export class SiteBuildError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SiteBuildError';
  }
}

const THEMES: Record<ThemePreset, { accent: string; radius: number; font: 'sans' | 'serif'; altBg: string; ink: string; hero: string }> = {
  corporate: { accent: '#0b5cad', radius: 8, font: 'sans', altBg: '#f6f7f9', ink: '#1c1f24', hero: '#eef4fb' },
  warm: { accent: '#9a3412', radius: 6, font: 'serif', altBg: '#faf5ef', ink: '#2b2118', hero: '#f7ece0' },
  clinic: { accent: '#0f766e', radius: 14, font: 'sans', altBg: '#f0f8f7', ink: '#17302e', hero: '#e6f4f2' },
  creative: { accent: '#6d28d9', radius: 4, font: 'sans', altBg: '#f5f3fa', ink: '#1b1630', hero: '#efe9fb' },
  minimal: { accent: '#374151', radius: 2, font: 'sans', altBg: '#f7f7f7', ink: '#111111', hero: '#ffffff' },
};

const fail = (message: string): never => {
  throw new SiteBuildError(message);
};
const esc = (s: string) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const text = (s: string) => esc(s).replace(/\r?\n/g, '<br>');
const xml = (s: string) => esc(s).replace(/&#39;/g, '&apos;');
const json = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const need = (value: string | undefined, name: string) => (value?.trim() ? value : fail(`${name} が空です`));

/** リンク先を検査する。許可しない形式は例外（黙って消すと、押せないボタンが公開されてしまうため）。 */
export function checkHref(href: string, what = 'リンク'): string {
  const u = href.trim();
  const ok = u !== '' && !/[\u0000-\u001f\s\\]/.test(u) && !u.startsWith('//') && (/^(https?:\/\/[^/]|mailto:[^@\s]+@|tel:\+?[\d-]+$)/i.test(u) || !/^[a-z][a-z0-9+.-]*:/i.test(u));
  return ok ? u : fail(`${what}の URL が不正です: ${href}`);
}
/** 画像の場所を検査する（https の URL か、サイト内のパス）。 */
export function checkSrc(src: string, what = '画像'): string {
  const u = src.trim();
  const ok = u !== '' && !/[\u0000-\u001f\s\\"<>]/.test(u) && !u.startsWith('//') && (/^https:\/\/[^/]/i.test(u) || !/^[a-z][a-z0-9+.-]*:/i.test(u));
  return ok ? u : fail(`${what}の場所が不正です（https:// かサイト内のパス）: ${src}`);
}
const absoluteUrl = (url: string, what: string) => (/^https:\/\/[^/\s"<>\\]+(\/[^\s"<>\\]*)?$/i.test(url.trim()) ? url.trim() : fail(`${what}は https:// で始まる URL にしてください: ${url}`));
const validDate = (d: string, what: string) => {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(`${d}T00:00:00Z`) : NaN;
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(d) ? d : fail(`${what}は実在する日付（YYYY-MM-DD）にしてください: ${d}`);
};

/** 明るさ（WCAG の相対輝度）。白い文字とのコントラスト比 4.5 以上を確認するために使う。 */
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// ---- 簡易 Markdown（外部ライブラリなし。生の HTML は書けない）
function inline(raw: string): string {
  const parts = raw.split(/(`[^`]+`|!\[[^\]]*\]\([^)\s]+\)|\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/);
  return parts
    .map((p, i) => {
      if (i % 2 === 0) return esc(p);
      if (p.startsWith('`')) return `<code>${esc(p.slice(1, -1))}</code>`;
      if (p.startsWith('![')) {
        const m = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(p)!;
        return `<img src="${esc(checkSrc(m[2]!))}" alt="${esc(m[1]!)}" loading="lazy">`;
      }
      if (p.startsWith('[')) {
        const m = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(p)!;
        return `<a href="${esc(checkHref(m[2]!))}">${inline(m[1]!)}</a>`;
      }
      if (p.startsWith('**')) return `<strong>${inline(p.slice(2, -2))}</strong>`;
      return `<em>${inline(p.slice(1, -1))}</em>`;
    })
    .join('');
}
/** 簡易 Markdown を HTML にする。# は baseLevel の見出しになる（ページ内では h2 の下の h3、記事では h2）。 */
export function markdownToHtml(src: string, baseLevel = 3): string {
  const out: string[] = [];
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  let para: string[] = [];
  let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
  let quote: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join('\n'))}</p>`);
    if (list) out.push(`<${list.tag}>${list.items.map((x) => `<li>${inline(x)}</li>`).join('')}</${list.tag}>`);
    if (quote.length) out.push(`<blockquote><p>${inline(quote.join('\n'))}</p></blockquote>`);
    para = [];
    list = null;
    quote = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^```/.test(line)) {
      flush();
      const code: string[] = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]!); i++) code.push(lines[i]!);
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      continue;
    }
    const h = /^(#{1,3})\s+(.+)$/.exec(line);
    const ul = /^[-*]\s+(.+)$/.exec(line);
    const ol = /^\d+\.\s+(.+)$/.exec(line);
    const q = /^>\s?(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (h) {
      flush();
      const level = Math.min(6, baseLevel + h[1]!.length - 1);
      out.push(`<h${level}>${inline(h[2]!)}</h${level}>`);
    } else if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      flush();
      out.push('<hr>');
    } else if (ul || ol) {
      const tag = ul ? 'ul' : 'ol';
      if (list && list.tag !== tag) flush();
      if (para.length || quote.length) flush();
      (list ??= { tag, items: [] }).items.push((ul ?? ol)![1]!);
    } else if (q) {
      if (para.length || list) flush();
      quote.push(q[1]!);
    } else {
      if (list || quote.length) flush();
      para.push(line.trim());
    }
  }
  flush();
  return out.join('\n');
}

// ---- スタイル（assets/site.css）
function buildCss(t: { accent: string; radius: number; font: 'sans' | 'serif'; altBg: string; ink: string; hero: string }) {
  const heading = t.font === 'serif' ? "'Hiragino Mincho ProN','Yu Mincho','Noto Serif JP',serif" : 'inherit';
  return `
:root{--accent:${t.accent};--radius:${t.radius}px;--ink:${t.ink};--alt:${t.altBg};--hero:${t.hero};--muted:#4b5563;--line:#e5e7eb;color-scheme:light}
*{box-sizing:border-box}
html{font-family:system-ui,-apple-system,'Hiragino Sans','Yu Gothic UI','Meiryo',sans-serif;line-height:1.75;color:var(--ink);-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:#fff}
img{max-width:100%;height:auto;display:block}
a{color:var(--accent)}
.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
.skip{position:absolute;left:-9999px}.skip:focus{left:8px;top:8px;background:#fff;padding:8px 12px;z-index:20}
.site-head{position:sticky;top:0;background:rgba(255,255,255,.96);border-bottom:1px solid var(--line);z-index:10}
.site-head .wrap{display:flex;align-items:center;gap:8px 24px;flex-wrap:wrap;min-height:60px;padding-top:6px;padding-bottom:6px}
.brand{font-weight:700;font-size:1.1rem;color:var(--ink);text-decoration:none;margin-right:auto}
.site-nav{display:flex;flex-wrap:wrap;gap:4px 18px}
.site-nav a{color:var(--ink);text-decoration:none;padding:6px 2px;border-bottom:2px solid transparent}
.site-nav a:hover,.site-nav a[aria-current=page]{border-bottom-color:var(--accent)}
.btn{display:inline-block;background:var(--accent);color:#fff;text-decoration:none;font-weight:700;padding:12px 28px;border-radius:var(--radius);border:2px solid var(--accent);cursor:pointer;font-size:1rem;font-family:inherit;line-height:1.4;text-align:center}
.btn.ghost{background:transparent;color:var(--accent)}
.btn.small{padding:7px 16px;font-size:.9rem}
a:focus-visible,.btn:focus-visible,summary:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}
.s{padding:72px 0}.s.alt{background:var(--alt)}
h1,h2,h3,h4{font-family:${heading};line-height:1.4}
h1{font-size:clamp(1.8rem,5vw,3rem);margin:0 0 20px}
h2{font-size:clamp(1.4rem,3.5vw,2rem);text-align:center;margin:0 0 16px}
h3{font-size:1.15rem;margin:0 0 8px}
.lead{color:var(--muted);text-align:center;max-width:720px;margin:0 auto 40px}
.s h2+.grid,.s h2+table,.s h2+.table-wrap,.s h2+.faq,.s h2+.timeline,.s h2+.stats,.s h2+form,.s h2+.access{margin-top:40px}
.hero{background:var(--hero);padding:88px 0}
.hero .wrap{display:grid;gap:40px;align-items:center}
.hero.split .wrap{grid-template-columns:1.1fr .9fr}
.hero:not(.split){text-align:center}.hero:not(.split) .lead{margin-left:auto;margin-right:auto}
.hero .lead{text-align:inherit;margin:0 0 32px;font-size:1.15rem}
.hero img{border-radius:var(--radius)}
.actions{display:flex;gap:12px;flex-wrap:wrap}.hero:not(.split) .actions{justify-content:center}
.note{font-size:.85rem;color:var(--muted);margin-top:16px}.note.center{text-align:center}
.page-head{background:var(--hero);padding:56px 0 40px}.page-head h1{margin:0}
.crumbs{font-size:.85rem;color:var(--muted);margin:0 0 12px}.crumbs a{color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:24px;list-style:none;margin:0;padding:0}
.card{background:#fff;border:1px solid var(--line);border-radius:var(--radius);padding:24px}
.card p{margin:0;color:var(--muted)}
.card h3 a{color:inherit}
.icon{font-size:2rem;line-height:1;margin-bottom:12px}
ol.steps{counter-reset:s}ol.steps li{counter-increment:s}ol.steps h3::before{content:counter(s) '. ';color:var(--accent)}
.plan{display:flex;flex-direction:column}.plan.hl{border:2px solid var(--accent)}
.price{font-size:2rem;font-weight:700;margin:8px 0}.price small{font-size:.9rem;font-weight:400;color:var(--muted)}
.plan ul{padding-left:1.2em;margin:16px 0 24px;flex:1}
.quote{margin:0 0 12px;font-size:1.05rem}figure{margin:0}figcaption{color:var(--muted);font-size:.9rem;margin-top:6px}
.faq details{border-bottom:1px solid var(--line);padding:16px 0;max-width:760px;margin:0 auto}
.faq summary{font-weight:700;cursor:pointer}.faq details p{margin:12px 0 0;color:var(--muted)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:24px;text-align:center;margin:0}
.stats div{margin:0}.stats dt{font-size:clamp(1.8rem,4vw,2.6rem);font-weight:700;color:var(--accent);line-height:1.2}.stats dd{margin:4px 0 0;color:var(--muted)}
.gallery img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--radius)}
.person img{width:96px;height:96px;object-fit:cover;border-radius:50%;margin-bottom:12px}
.timeline{list-style:none;margin:0 auto;padding:0;max-width:760px;border-left:2px solid var(--line)}
.timeline li{padding:0 0 24px 24px;position:relative}.timeline li::before{content:'';position:absolute;left:-7px;top:8px;width:12px;height:12px;border-radius:50%;background:var(--accent)}
.timeline strong{display:block}
.table-wrap{overflow-x:auto}
table{border-collapse:collapse;width:100%;max-width:860px;margin:0 auto}
th,td{border-bottom:1px solid var(--line);padding:12px 14px;text-align:left;vertical-align:top}
thead th{background:var(--alt)}tbody th{width:30%;font-weight:700;white-space:nowrap}
.prose{max-width:760px;margin:0 auto}.prose h2{text-align:left}.prose h3,.prose h4{margin-top:2em}.prose img{border-radius:var(--radius);margin:1.5em 0}
.prose pre{background:#111827;color:#e5e7eb;padding:16px;border-radius:var(--radius);overflow-x:auto}.prose code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.92em}
.prose :not(pre)>code{background:var(--alt);padding:2px 6px;border-radius:4px}
.prose blockquote{margin:1.5em 0;padding:4px 20px;border-left:4px solid var(--accent);color:var(--muted)}
.cta-band{background:var(--accent);color:#fff;text-align:center}.cta-band h2,.cta-band p{color:#fff}.cta-band .btn{background:#fff;color:var(--accent);border-color:#fff}
.access{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px;max-width:860px;margin:0 auto}
.access dl{margin:0}.access dt{font-weight:700;margin-top:12px}.access dd{margin:0;color:var(--muted)}
.posts{list-style:none;margin:0 auto;padding:0;max-width:760px}.posts li{padding:20px 0;border-bottom:1px solid var(--line)}
.posts time{color:var(--muted);font-size:.9rem}.posts h3{margin:4px 0}.posts p{margin:0;color:var(--muted)}
.more{text-align:center;margin-top:32px}
.meta{color:var(--muted);font-size:.9rem}
form{max-width:560px;margin:0 auto;display:grid;gap:16px}
label{font-weight:700;display:block}label span{color:#b91c1c;font-size:.85rem;margin-left:6px}
input,textarea{width:100%;padding:10px 12px;border:1px solid #9ca3af;border-radius:6px;font:inherit;margin-top:4px;background:#fff;color:var(--ink)}
textarea{min-height:140px}
.hp{position:absolute;left:-9999px}
.site-foot{background:#1c1f24;color:#d1d5db;padding:36px 0;font-size:.9rem}
.site-foot .wrap{display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px 24px}
.site-foot a{color:#d1d5db;margin-right:16px}.site-foot p{margin:0}
@media (max-width:720px){.s{padding:48px 0}.hero{padding:56px 0}.hero.split .wrap{grid-template-columns:1fr}.btn{width:100%}.site-head .btn{width:auto}tbody th{white-space:normal}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
@media print{.site-head,.site-foot,.skip{display:none}.s{padding:24px 0}}
`
    .trim()
    .replace(/\n/g, '');
}

const pageFile = (path: string) => (path === '/' ? 'index.html' : `${path.slice(1)}index.html`);
const PATH = /^\/([a-z0-9]+(-[a-z0-9]+)*\/)*$/;
const ID = /^[a-z][a-z0-9-]{0,40}$/;
const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

/** サイトを作る。必須の項目が空・パスの重複・URL や色が不正な場合は例外。内部リンクの切れなどは warnings に入れる。 */
export function buildSite(c: SiteConfig): SiteBuild {
  need(c.name, 'name');
  need(c.description, 'description');
  const base = absoluteUrl(c.baseUrl, 'baseUrl').replace(/\/+$/, '');
  const lang = c.lang ?? 'ja';
  if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(lang)) fail(`lang が不正です: ${lang}`);
  const preset = c.theme?.preset ?? 'corporate';
  if (!(preset in THEMES)) fail(`theme.preset が不正です: ${String(preset)}`);
  const theme = { ...THEMES[preset] };
  if (c.theme?.accent !== undefined) {
    if (!/^#[0-9a-fA-F]{6}$/.test(c.theme.accent)) fail('theme.accent は #rrggbb の形式で指定してください');
    theme.accent = c.theme.accent.toLowerCase();
  }
  if (c.theme?.font) theme.font = c.theme.font;
  if (1.05 / (luminance(theme.accent) + 0.05) < 4.5) fail(`accent（${theme.accent}）は白い文字とのコントラストが足りません（4.5 以上になる濃い色にしてください）`);
  const defaultOg = c.ogImage === undefined ? null : absoluteUrl(c.ogImage, 'ogImage');
  const blogPath = c.blogPath ?? '/blog/';
  if (!PATH.test(blogPath) || blogPath === '/') fail(`blogPath が不正です: ${blogPath}`);

  const warnings: string[] = [];
  const pages: Page[] = [...c.pages];
  if (!pages.some((p) => p.path === '/')) fail('トップページ（path: "/"）がありません');
  const posts = [...(c.posts ?? [])].map((p) => ({ ...p, date: validDate(p.date, `記事「${p.slug}」の date`) })).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  for (const p of posts) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) fail(`記事の slug は小文字の英数字とハイフンにしてください: ${p.slug}`);
    need(p.title, `記事「${p.slug}」の title`);
    need(p.description, `記事「${p.slug}」の description`);
  }
  if (posts.length && !pages.some((p) => p.path === blogPath)) {
    pages.push({ path: blogPath, title: 'ブログ', description: `${c.name}の新着情報・お知らせの一覧です。最新の記事から順に掲載しています。`, sections: [{ type: 'posts', heading: '記事一覧', limit: 1000 }] });
  }
  const paths = new Set<string>();
  for (const p of pages) {
    if (!PATH.test(p.path)) fail(`ページの path が不正です（小文字の英数字とハイフンを / で囲む）: ${p.path}`);
    if (paths.has(p.path)) fail(`ページの path が重複しています: ${p.path}`);
    paths.add(p.path);
  }
  const postPaths = new Set<string>();
  for (const p of posts) {
    const path = `${blogPath}${p.slug}/`;
    if (paths.has(path) || postPaths.has(path)) fail(`記事の path がほかのページと重複しています: ${path}`);
    postPaths.add(path);
  }

  const ids = new Map<string, Set<string>>(); // ページごとの id（アンカーの検査用）
  const hrefs: { from: string; href: string }[] = [];
  let currentPage = '/';
  const link = (l: Link, what: string) => {
    need(l.label, `${what}の文字`);
    const href = checkHref(l.href, `「${l.label}」`);
    hrefs.push({ from: currentPage, href });
    return href;
  };
  const button = (cta: Cta, cls = '') => `<a class="btn${cls}" href="${esc(link(cta, 'ボタン'))}">${esc(cta.label)}</a>`;
  const img = (i: Image, cls = '') => {
    if (typeof i.alt !== 'string') fail(`画像の alt がありません: ${i.src}`);
    const size = i.width && i.height ? ` width="${Math.floor(i.width)}" height="${Math.floor(i.height)}"` : '';
    return `<img${cls ? ` class="${cls}"` : ''} src="${esc(checkSrc(i.src))}" alt="${esc(i.alt)}"${size} loading="lazy">`;
  };
  const items = <T>(list: readonly T[] | undefined, name: string): readonly T[] => (list?.length ? list : fail(`${name} が空です（使わない区画は sections から外してください）`));
  const lead = (s?: string) => (s ? `<p class="lead">${text(s)}</p>` : '');
  const postItem = (p: (typeof posts)[number]) => `<li><time datetime="${p.date}">${p.date}</time><h3><a href="${blogPath}${p.slug}/">${esc(p.title)}</a></h3><p>${esc(p.description)}</p></li>`;

  const formActions: string[] = [];
  const faqItems: { question: string; answer: string }[] = [];
  const renderSection = (s: Section, index: number, alt: boolean): string => {
    const id = s.id ?? `${s.type}${index > 0 ? `-${index}` : ''}`;
    if (!ID.test(id)) fail(`区画の id が不正です: ${id}`);
    const pageIds = ids.get(currentPage)!;
    if (pageIds.has(id)) fail(`区画の id が同じページ内で重複しています: ${id}`);
    pageIds.add(id);
    const wrap = (inner: string, cls = '', heading?: string) =>
      `<section class="s${cls ? ` ${cls}` : ''}${alt ? ' alt' : ''}" id="${id}"${heading ? ` aria-labelledby="${id}-h"` : ''}><div class="wrap">${heading ? `<h2 id="${id}-h">${esc(heading)}</h2>` : ''}${inner}</div></section>`;
    switch (s.type) {
      case 'hero':
        fail('hero は先頭にだけ置けます');
        return '';
      case 'features': {
        const list = items(s.items, 'features.items');
        return wrap(`${lead(s.lead)}<ul class="grid">${list.map((f) => `<li class="card">${f.icon ? `<div class="icon" aria-hidden="true">${esc(f.icon)}</div>` : ''}<h3>${f.href ? `<a href="${esc(link({ label: f.title, href: f.href }, '特長'))}">${esc(f.title)}</a>` : esc(need(f.title, 'features の title'))}</h3><p>${text(f.body)}</p></li>`).join('')}</ul>`, '', need(s.heading, `${id}.heading`));
      }
      case 'steps':
        return wrap(`${lead(s.lead)}<ol class="grid steps">${items(s.items, 'steps.items').map((x) => `<li class="card"><h3>${esc(x.title)}</h3><p>${text(x.body)}</p></li>`).join('')}</ol>`, '', need(s.heading, `${id}.heading`));
      case 'pricing':
        return wrap(
          `${lead(s.lead)}<ul class="grid">${items(s.plans, 'pricing.plans').map((p) => `<li class="card plan${p.highlighted ? ' hl' : ''}"><h3>${esc(p.name)}</h3>${p.description ? `<p>${text(p.description)}</p>` : ''}<div class="price">${esc(p.price)}${p.period ? ` <small>${esc(p.period)}</small>` : ''}</div><ul>${p.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>${p.cta ? button(p.cta, p.highlighted ? '' : ' ghost') : ''}</li>`).join('')}</ul>${s.note ? `<p class="note center">${text(s.note)}</p>` : ''}`,
          '',
          need(s.heading, `${id}.heading`),
        );
      case 'testimonials':
        return wrap(`<ul class="grid">${items(s.items, 'testimonials.items').map((v) => `<li class="card"><figure><blockquote class="quote">${text(v.quote)}</blockquote><figcaption>${esc(v.name)}${v.role ? `（${esc(v.role)}）` : ''}</figcaption></figure></li>`).join('')}</ul>`, '', need(s.heading, `${id}.heading`));
      case 'faq': {
        const list = items(s.items, 'faq.items');
        faqItems.push(...list);
        return wrap(`<div class="faq">${list.map((q) => `<details><summary>${esc(q.question)}</summary><p>${text(q.answer)}</p></details>`).join('')}</div>`, '', need(s.heading, `${id}.heading`));
      }
      case 'stats':
        return wrap(`<dl class="stats">${items(s.items, 'stats.items').map((x) => `<div><dt>${esc(x.value)}</dt><dd>${esc(x.label)}</dd></div>`).join('')}</dl>`, '', s.heading);
      case 'gallery':
        return wrap(`${lead(s.lead)}<ul class="grid gallery">${items(s.items, 'gallery.items').map((g) => `<li><figure>${img(g)}${g.caption ? `<figcaption>${esc(g.caption)}</figcaption>` : ''}</figure></li>`).join('')}</ul>`, '', need(s.heading, `${id}.heading`));
      case 'team':
        return wrap(`${lead(s.lead)}<ul class="grid">${items(s.items, 'team.items').map((m) => `<li class="card person">${m.image ? img(m.image) : ''}<h3>${esc(m.name)}</h3>${m.role ? `<p class="meta">${esc(m.role)}</p>` : ''}${m.bio ? `<p>${text(m.bio)}</p>` : ''}</li>`).join('')}</ul>`, '', need(s.heading, `${id}.heading`));
      case 'timeline':
        return wrap(`<ol class="timeline">${items(s.items, 'timeline.items').map((t) => `<li><strong>${esc(t.label)}</strong>${text(t.body)}</li>`).join('')}</ol>`, '', need(s.heading, `${id}.heading`));
      case 'table': {
        const rows = items(s.rows, 'table.rows');
        const width = s.columns?.length ?? 2;
        if (rows.some((r) => r.length !== width)) fail(`table の行の列数が合っていません（${width} 列）: ${id}`);
        const head = s.columns ? `<thead><tr>${s.columns.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>` : '';
        const body = rows.map((r) => `<tr>${r.map((cell, i) => (!s.columns && i === 0 ? `<th scope="row">${esc(cell)}</th>` : `<td>${text(cell)}</td>`)).join('')}</tr>`).join('');
        return wrap(`${lead(s.lead)}<div class="table-wrap"><table>${head}<tbody>${body}</tbody></table></div>`, '', need(s.heading, `${id}.heading`));
      }
      case 'text':
        return wrap(`<div class="prose">${markdownToHtml(need(s.body, `${id}.body`), 3)}</div>`, '', s.heading);
      case 'cta':
        return `<section class="s cta-band" id="${id}" aria-labelledby="${id}-h"><div class="wrap"><h2 id="${id}-h">${esc(need(s.heading, `${id}.heading`))}</h2>${s.body ? `<p>${text(s.body)}</p>` : ''}<p>${button(s.cta)}</p></div></section>`;
      case 'access': {
        const rows: string[] = [];
        if (s.address) rows.push(`<dt>住所</dt><dd>${text(s.address)}</dd>`);
        for (const h of s.hours ?? []) rows.push(`<dt>${esc(h.label)}</dt><dd>${text(h.value)}</dd>`);
        if (s.tel) {
          if (!/^\+?[\d-]{6,20}$/.test(s.tel)) fail(`電話番号が不正です: ${s.tel}`);
          rows.push(`<dt>電話</dt><dd><a href="tel:${esc(s.tel)}">${esc(s.tel)}</a></dd>`);
        }
        if (s.email) {
          if (!/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(s.email)) fail(`メールアドレスが不正です: ${s.email}`);
          rows.push(`<dt>メール</dt><dd><a href="mailto:${esc(s.email)}">${esc(s.email)}</a></dd>`);
        }
        if (!rows.length) fail('access に住所・営業時間・電話・メールのいずれかが必要です');
        const map = s.mapUrl ? `<p>${button({ label: '地図を開く', href: absoluteUrl(s.mapUrl, 'mapUrl') }, ' ghost')}</p>` : '';
        return wrap(`<div class="access"><dl>${rows.join('')}</dl><div>${map}${s.note ? `<p class="note">${text(s.note)}</p>` : ''}</div></div>`, '', need(s.heading, `${id}.heading`));
      }
      case 'contact': {
        const fields = s.fields ?? [{ name: 'name', label: 'お名前', required: true }, { name: 'email', label: 'メールアドレス', type: 'email' as const, required: true }, { name: 'message', label: 'お問い合わせ内容', type: 'textarea' as const, required: true }];
        const seen = new Set<string>(['website']);
        const inputs = fields.map((f) => {
          if (!/^[a-zA-Z][\w-]{0,63}$/.test(f.name) || seen.has(f.name)) fail(`フォームの項目名が不正か重複しています: ${f.name}`);
          seen.add(f.name);
          const type = f.type ?? 'text';
          if (!['text', 'email', 'tel', 'textarea'].includes(type)) fail(`フォームの種類が不正です: ${String(type)}`);
          const attrs = `id="${id}-${f.name}" name="${f.name}"${f.required ? ' required' : ''}`;
          const autocomplete = ({ name: 'name', email: 'email', tel: 'tel', company: 'organization' } as Record<string, string>)[f.name];
          return `<div><label for="${id}-${f.name}">${esc(f.label)}${f.required ? '<span>必須</span>' : ''}</label>${type === 'textarea' ? `<textarea ${attrs} maxlength="4000"></textarea>` : `<input type="${type}" ${attrs} maxlength="200"${autocomplete ? ` autocomplete="${autocomplete}"` : ''}>`}</div>`;
        });
        const action = checkHref(s.action, 'フォームの送信先');
        formActions.push(action);
        const privacy = s.privacyHref ? `<p class="note"><a href="${esc(link({ label: 'プライバシーポリシー', href: s.privacyHref }, 'リンク'))}">プライバシーポリシー</a>に同意のうえ送信してください。</p>` : '';
        // website は人には見えない項目（自動投稿よけ）。値が入っていたら受信側で捨てる
        return wrap(`${lead(s.lead)}<form method="post" action="${esc(action)}">${inputs.join('')}<div class="hp" aria-hidden="true"><label>website<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div><div><button class="btn" type="submit">${esc(s.submitLabel ?? '送信する')}</button></div>${privacy}</form>`, '', need(s.heading, `${id}.heading`));
      }
      case 'posts': {
        if (!posts.length) fail('posts 区画を使うには posts（記事）が必要です');
        const limit = Math.max(1, Math.floor(s.limit ?? 5));
        const shown = posts.slice(0, limit);
        const more = posts.length > shown.length ? `<p class="more"><a class="btn ghost" href="${blogPath}">${esc(s.moreLabel ?? 'すべての記事')}</a></p>` : '';
        if (more) hrefs.push({ from: currentPage, href: blogPath });
        for (const p of shown) hrefs.push({ from: currentPage, href: `${blogPath}${p.slug}/` });
        return wrap(`<ul class="posts">${shown.map(postItem).join('')}</ul>${more}`, '', need(s.heading, `${id}.heading`));
      }
      default: {
        const never: never = s;
        return fail(`未対応の区画です: ${JSON.stringify(never)}`);
      }
    }
  };

  const css = buildCss(theme);
  const cssHref = `/assets/site.css?v=${hash(css)}`;
  const iconChar = [...(c.icon ?? c.name)][0] ?? '■';
  const favicon = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="${theme.accent}"/><text x="50" y="68" font-size="56" text-anchor="middle" fill="#fff" font-family="sans-serif">${esc(iconChar)}</text></svg>`)}`;
  const org = c.organization;
  if (org?.type !== undefined && !/^[A-Z][A-Za-z]{2,40}$/.test(org.type)) fail(`organization.type が不正です: ${org.type}`);
  if (org?.logo) absoluteUrl(org.logo, 'organization.logo');
  const sameAs = (org?.sameAs ?? []).map((u) => absoluteUrl(u, 'organization.sameAs'));

  const head = (o: { path: string; title: string; description: string; og?: string | null; type?: 'website' | 'article'; noindex?: boolean; ld: unknown[]; published?: string }) => {
    const url = `${base}${o.path}`;
    const og = o.og ?? defaultOg;
    return [
      '<!doctype html>',
      `<html lang="${lang}">`,
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width,initial-scale=1">',
      `<title>${esc(o.title)}</title>`,
      `<meta name="description" content="${esc(o.description)}">`,
      o.noindex ? '<meta name="robots" content="noindex,follow">' : '',
      `<meta name="theme-color" content="${theme.accent}">`,
      `<link rel="canonical" href="${esc(url)}">`,
      `<link rel="icon" href="${favicon}">`,
      posts.length ? `<link rel="alternate" type="application/rss+xml" title="${esc(c.name)}" href="/feed.xml">` : '',
      `<meta property="og:type" content="${o.type ?? 'website'}">`,
      `<meta property="og:site_name" content="${esc(c.name)}">`,
      `<meta property="og:title" content="${esc(o.title)}">`,
      `<meta property="og:description" content="${esc(o.description)}">`,
      `<meta property="og:url" content="${esc(url)}">`,
      og ? `<meta property="og:image" content="${esc(og)}">` : '',
      o.published ? `<meta property="article:published_time" content="${o.published}">` : '',
      `<meta name="twitter:card" content="${og ? 'summary_large_image' : 'summary'}">`,
      `<link rel="stylesheet" href="${cssHref}">`,
      ...o.ld.map((d) => `<script type="application/ld+json">${json({ '@context': 'https://schema.org', ...(d as object) })}</script>`),
      '</head>',
    ];
  };
  const chrome = (path: string, main: string) => {
    const saved = currentPage;
    currentPage = '(共通のメニュー・フッター)';
    const html = chromeHtml(path, main);
    currentPage = saved;
    return html;
  };
  const chromeHtml = (path: string, main: string) => [
    '<body>',
    '<a class="skip" href="#main">本文へ移動</a>',
    `<header class="site-head"><div class="wrap"><a class="brand" href="/">${esc(c.name)}</a><nav class="site-nav" aria-label="メイン">${c.nav.map((n) => `<a href="${esc(link(n, 'メニュー'))}"${n.href.split(/[?#]/)[0] === path && !n.href.includes('#') ? ' aria-current="page"' : ''}>${esc(n.label)}</a>`).join('')}</nav>${c.headerCta ? button(c.headerCta, ' small') : ''}</div></header>`,
    `<main id="main">${main}</main>`,
    `<footer class="site-foot"><div class="wrap"><div><p>© ${c.footer?.year !== undefined ? `${esc(String(c.footer.year))} ` : ''}${esc(c.footer?.company ?? c.name)}</p>${c.footer?.note ? `<p>${text(c.footer.note)}</p>` : ''}</div><nav aria-label="フッター">${(c.footer?.links ?? []).map((l) => `<a href="${esc(link(l, 'フッター'))}">${esc(l.label)}</a>`).join('')}</nav></div></footer>`,
    '</body>',
    '</html>',
  ];
  const titleOf = (p: Page) => (p.path === '/' ? p.title : `${p.title} | ${c.name}`);

  const files: Record<string, string> = { 'assets/site.css': css };
  const urls: string[] = [];
  const sitemap: { loc: string; lastmod?: string }[] = [];
  const known = new Set<string>([...paths, ...postPaths, '/feed.xml', '/sitemap.xml', '/robots.txt', '/404.html']);

  for (const p of pages) {
    currentPage = p.path;
    ids.set(p.path, new Set());
    need(p.title, `ページ ${p.path} の title`);
    need(p.description, `ページ ${p.path} の description`);
    if (p.updated) validDate(p.updated, `ページ ${p.path} の updated`);
    const og = p.ogImage === undefined ? null : absoluteUrl(p.ogImage, 'ogImage');
    if (!p.sections.length) fail(`ページ ${p.path} の sections が空です`);
    if (p.sections.some((s, i) => s.type === 'hero' && i > 0)) fail('hero は先頭にだけ置けます');
    faqItems.length = 0;
    const first = p.sections[0]!;
    let main = '';
    let rest = p.sections;
    if (first.type === 'hero') {
      const hid = first.id ?? 'hero';
      if (!ID.test(hid)) fail(`区画の id が不正です: ${hid}`);
      ids.get(p.path)!.add(hid);
      main += `<section class="hero${first.image ? ' split' : ''}" id="${hid}"><div class="wrap"><div><h1>${text(need(first.heading, 'hero.heading'))}</h1>${first.lead ? `<p class="lead">${text(first.lead)}</p>` : ''}<div class="actions">${first.cta ? button(first.cta) : ''}${first.secondaryCta ? button(first.secondaryCta, ' ghost') : ''}</div>${first.note ? `<p class="note">${text(first.note)}</p>` : ''}</div>${first.image ? img(first.image) : ''}</div></section>`;
      rest = p.sections.slice(1);
    } else {
      const crumbs = p.path === '/' ? '' : `<p class="crumbs"><a href="/">ホーム</a> / ${esc(p.title)}</p>`;
      main += `<header class="page-head"><div class="wrap">${crumbs}<h1>${text(p.heading ?? p.title)}</h1></div></header>`;
    }
    let alt = false;
    rest.forEach((s, i) => {
      const html = renderSection(s, i + 1, s.type === 'cta' ? false : alt);
      if (s.type !== 'cta') alt = !alt;
      main += html;
    });
    const ld: unknown[] = [];
    if (p.path === '/') {
      ld.push({ '@type': 'WebSite', name: c.name, url: `${base}/`, inLanguage: lang });
      ld.push({ '@type': org?.type ?? 'Organization', name: c.name, url: `${base}/`, ...(org?.telephone ? { telephone: org.telephone } : {}), ...(org?.email ? { email: org.email } : {}), ...(org?.address ? { address: org.address } : {}), ...(org?.logo ? { logo: org.logo } : {}), ...(sameAs.length ? { sameAs } : {}) });
    } else {
      ld.push({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'ホーム', item: `${base}/` }, { '@type': 'ListItem', position: 2, name: p.title, item: `${base}${p.path}` }] });
    }
    if (faqItems.length) ld.push({ '@type': 'FAQPage', mainEntity: faqItems.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })) });
    const title = titleOf(p);
    if ([...title].length > 60) warnings.push(`${p.path}: title が長めです（${[...title].length} 文字。検索結果で切れる目安は 30 文字前後）`);
    const dl = [...p.description].length;
    if (dl < 40 || dl > 160) warnings.push(`${p.path}: description は 70〜120 文字が目安です（現在 ${dl} 文字）`);
    files[pageFile(p.path)] = [...head({ path: p.path, title, description: p.description, og, noindex: p.noindex, ld }), ...chrome(p.path, main)].join('\n');
    urls.push(p.path);
    if (!p.noindex) sitemap.push({ loc: `${base}${p.path}`, lastmod: p.updated });
  }

  for (const p of posts) {
    const path = `${blogPath}${p.slug}/`;
    currentPage = path;
    ids.set(path, new Set());
    const body = markdownToHtml(need(p.body, `記事「${p.slug}」の body`), 2);
    const main = `<header class="page-head"><div class="wrap"><p class="crumbs"><a href="/">ホーム</a> / <a href="${blogPath}">ブログ</a> / ${esc(p.title)}</p><h1>${esc(p.title)}</h1><p class="meta"><time datetime="${p.date}">${p.date}</time>${p.tags?.length ? ` ・ ${p.tags.map(esc).join(' / ')}` : ''}</p></div></header><article class="s"><div class="wrap">${p.image ? img(p.image) : ''}<div class="prose">${body}</div></div></article>`;
    const ogImg = p.image && /^https:/i.test(p.image.src) ? p.image.src : null;
    const ld = [{ '@type': 'BlogPosting', headline: p.title, description: p.description, datePublished: p.date, mainEntityOfPage: `${base}${path}`, author: { '@type': 'Organization', name: c.footer?.company ?? c.name } }];
    files[pageFile(path)] = [...head({ path, title: `${p.title} | ${c.name}`, description: p.description, og: ogImg, type: 'article', published: p.date, ld }), ...chrome(path, main)].join('\n');
    urls.push(path);
    sitemap.push({ loc: `${base}${path}`, lastmod: p.date });
  }

  currentPage = '/404.html';
  files['404.html'] = [
    ...head({ path: '/404.html', title: `ページが見つかりません | ${c.name}`, description: '指定のページは見つかりませんでした。', noindex: true, ld: [] }),
    ...chrome('/404.html', `<header class="page-head"><div class="wrap"><h1>ページが見つかりません</h1></div></header><section class="s"><div class="wrap"><p>URL が変更されたか、削除された可能性があります。</p><p><a class="btn" href="/">トップページへ戻る</a></p></div></section>`),
  ].join('\n');

  files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map((u) => `<url><loc>${xml(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
  const hidden = pages.filter((p) => p.noindex).map((p) => `Disallow: ${p.path}`);
  files['robots.txt'] = `User-agent: *\n${hidden.length ? hidden.join('\n') : 'Allow: /'}\n\nSitemap: ${base}/sitemap.xml\n`;
  if (posts.length) {
    const items = posts.slice(0, 30).map((p) => `<item><title>${xml(p.title)}</title><link>${xml(`${base}${blogPath}${p.slug}/`)}</link><guid isPermaLink="true">${xml(`${base}${blogPath}${p.slug}/`)}</guid><pubDate>${new Date(`${p.date}T00:00:00Z`).toUTCString()}</pubDate><description>${xml(p.description)}</description></item>`).join('\n');
    files['feed.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${xml(c.name)}</title><link>${xml(`${base}/`)}</link><description>${xml(c.description)}</description><language>${lang}</language>\n${items}\n</channel></rss>\n`;
  }
  // 配信時のヘッダー（Cloudflare Pages / Netlify 形式）。スクリプトは使わない。フォームの送信先の https オリジンだけ追加で許可する。
  const formOrigins = [...new Set(formActions.filter((a) => /^https?:\/\//i.test(a)).map((a) => new URL(a).origin))];
  const csp = `default-src 'none'; style-src 'self'; img-src 'self' https: data:; form-action 'self'${formOrigins.length ? ` ${formOrigins.join(' ')}` : ''}; base-uri 'none'; frame-ancestors 'none'`;
  files._headers = `/*\n  Content-Security-Policy: ${csp}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n`;

  // 内部リンクの検査: 存在しないページ・ページ内にないアンカー
  const seenLink = new Set<string>();
  for (const { from, href } of hrefs) {
    const key = `${from}\u0000${href}`;
    if (seenLink.has(key) || !href.startsWith('/') || href.startsWith('//')) continue;
    seenLink.add(key);
    const [pathPart = '', hashPart] = href.replace(/\?[^#]*/, '').split('#') as [string, string | undefined];
    if (/\.[a-z0-9]{2,5}$/i.test(pathPart) && !known.has(pathPart)) continue; // 利用先が用意する静的ファイル（PDF・画像など）
    if (!known.has(pathPart)) warnings.push(`${from}: リンク先のページがありません: ${href}`);
    else if (hashPart && ids.has(pathPart) && !ids.get(pathPart)!.has(hashPart)) warnings.push(`${from}: リンク先のページに #${hashPart} がありません: ${href}`);
  }
  if (!defaultOg && !pages.every((p) => p.ogImage)) warnings.push('ogImage がありません（SNS で共有したときの画像が出ません）');
  return { files, warnings, urls };
}
