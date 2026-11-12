/**
 * ランディングページ（LP）を、内容のデータから 1 ファイルの静的な HTML として作る。
 * ヒーロー・特長・導入の流れ・料金・お客様の声・よくある質問・問い合わせフォーム・フッターを、必要なものだけ並べる。
 * 外部ファイルと JavaScript を使わない（表示が速く、CSP を厳しくできる）。スマートフォン対応・見出しの階層・OGP・FAQ の構造化データを含む。
 * 文章はすべてエスケープし、リンク先は http / https / mailto / tel / ページ内・相対パスだけを許可する。
 * 画像の最適化・アクセス解析・フォームの受信処理・デザインの細かな作り込みは利用先で行う。
 */
export type Cta = { label: string; href: string };
export type LandingContent = {
  lang?: string;
  /** ページの題名（title タグ・OGP）。 */
  title: string;
  /** 検索結果や共有時に出る説明（120 文字前後）。 */
  description: string;
  /** 公開する URL（canonical・OGP）。 */
  url?: string;
  /** 共有時の画像の URL（https）。 */
  ogImage?: string;
  brand: string;
  /** 強調色（#rrggbb）。文字が白で読める濃さにする。 */
  accent?: string;
  hero: { heading: string; lead?: string; cta: Cta; secondaryCta?: Cta; note?: string };
  features?: { heading: string; items: readonly { title: string; body: string; icon?: string }[] };
  steps?: { heading: string; items: readonly { title: string; body: string }[] };
  pricing?: { heading: string; note?: string; plans: readonly { name: string; price: string; period?: string; description?: string; features: readonly string[]; cta: Cta; highlighted?: boolean }[] };
  testimonials?: { heading: string; items: readonly { quote: string; name: string; role?: string }[] };
  faq?: { heading: string; items: readonly { question: string; answer: string }[] };
  contact?: { heading: string; lead?: string; /** 送信先（POST）。 */ action: string; submitLabel?: string; fields?: readonly { name: string; label: string; type?: 'text' | 'email' | 'tel' | 'textarea'; required?: boolean }[]; privacyHref?: string };
  footer?: { company: string; links?: readonly Cta[] };
};
export class LandingPageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LandingPageError';
  }
}

const esc = (s: string) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const text = (s: string) => esc(s).replace(/\r?\n/g, '<br>');

/** リンク先を検査する。許可しない形式は例外（黙って消すと、押せないボタンが公開されてしまうため）。 */
export function checkHref(href: string, what = 'リンク'): string {
  const u = href.trim();
  const ok = u !== '' && !/[\u0000-\u001f\s\\]/.test(u) && !u.startsWith('//') && (/^(https?:\/\/[^/]|mailto:[^@\s]+@|tel:\+?[\d-]+$)/i.test(u) || !/^[a-z][a-z0-9+.-]*:/i.test(u));
  if (!ok) throw new LandingPageError(`${what}の URL が不正です: ${href}`);
  return u;
}
const absolute = (url: string, what: string) => { if (!/^https:\/\/[^/\s]+/i.test(url.trim()) || /[\s"<>\\]/.test(url.trim())) throw new LandingPageError(`${what}は https:// で始まる URL にしてください: ${url}`); return url.trim(); };
/** 明るさ（WCAG の相対輝度）。白い文字とのコントラスト比 4.5 以上を確認するために使う。 */
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const css = (accent: string) => `
*{box-sizing:border-box}
html{font-family:system-ui,-apple-system,'Hiragino Sans','Yu Gothic UI','Meiryo',sans-serif;line-height:1.7;color:#1c1f24;-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:#fff}
a{color:${accent}}
.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
.skip{position:absolute;left:-9999px}.skip:focus{left:8px;top:8px;background:#fff;padding:8px 12px;z-index:10}
header{position:sticky;top:0;background:rgba(255,255,255,.95);border-bottom:1px solid #e5e7eb;z-index:5}
header .wrap{display:flex;justify-content:space-between;align-items:center;min-height:60px;gap:16px}
.brand{font-weight:700;font-size:1.1rem;color:#1c1f24;text-decoration:none}
.btn{display:inline-block;background:${accent};color:#fff;text-decoration:none;font-weight:700;padding:12px 28px;border-radius:8px;border:2px solid ${accent};cursor:pointer;font-size:1rem;font-family:inherit;line-height:1.4}
.btn.ghost{background:transparent;color:${accent}}
.btn.small{padding:8px 18px;font-size:.9rem}
.btn:focus-visible,a:focus-visible,summary:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #f59e0b;outline-offset:2px}
section{padding:72px 0}
section.alt{background:#f6f7f9}
h1{font-size:clamp(1.8rem,5vw,3rem);line-height:1.3;margin:0 0 20px}
h2{font-size:clamp(1.4rem,3.5vw,2rem);line-height:1.4;text-align:center;margin:0 0 40px}
h3{font-size:1.15rem;margin:0 0 8px;line-height:1.5}
.hero{text-align:center;padding:96px 0}
.hero p.lead{font-size:1.15rem;color:#4b5563;max-width:720px;margin:0 auto 32px}
.actions{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
.note{font-size:.85rem;color:#6b7280;margin-top:16px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:24px;list-style:none;margin:0;padding:0}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:24px}
.card p{margin:0;color:#4b5563}
.icon{font-size:2rem;line-height:1;margin-bottom:12px}
ol.steps{counter-reset:s}ol.steps li{counter-increment:s}ol.steps h3::before{content:counter(s) '. ';color:${accent}}
.plan{display:flex;flex-direction:column}.plan.hl{border:2px solid ${accent}}
.price{font-size:2rem;font-weight:700;margin:8px 0}.price small{font-size:.9rem;font-weight:400;color:#6b7280}
.plan ul{padding-left:1.2em;margin:16px 0 24px;flex:1}
blockquote{margin:0 0 12px;font-size:1.05rem}figure{margin:0}figcaption{color:#6b7280;font-size:.9rem}
details{border-bottom:1px solid #e5e7eb;padding:16px 0;max-width:760px;margin:0 auto}
summary{font-weight:700;cursor:pointer}details p{margin:12px 0 0;color:#4b5563}
form{max-width:560px;margin:0 auto;display:grid;gap:16px}
label{font-weight:700;display:block}label span{color:#b91c1c;font-size:.85rem;margin-left:6px}
input,textarea{width:100%;padding:10px 12px;border:1px solid #9ca3af;border-radius:6px;font:inherit;margin-top:4px}
textarea{min-height:140px}
.hp{position:absolute;left:-9999px}
footer{background:#1c1f24;color:#d1d5db;padding:32px 0;font-size:.9rem}
footer .wrap{display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px}
footer a{color:#d1d5db;margin-left:16px}
@media (max-width:600px){section{padding:48px 0}.hero{padding:64px 0}.btn{width:100%;text-align:center}header .btn{width:auto}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`.trim().replace(/\n/g, '');

/** LP の HTML を作る。必須の項目が空、URL や色が不正な場合は例外。 */
export function renderLandingPage(c: LandingContent): string {
  const need = (value: string | undefined, name: string) => { if (!value?.trim()) throw new LandingPageError(`${name} が空です`); return value; };
  need(c.title, 'title'); need(c.description, 'description'); need(c.brand, 'brand'); need(c.hero?.heading, 'hero.heading'); need(c.hero?.cta?.label, 'hero.cta.label');
  const lang = c.lang ?? 'ja';
  if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(lang)) throw new LandingPageError(`lang が不正です: ${lang}`);
  const accent = c.accent ?? '#0b5cad';
  if (!/^#[0-9a-fA-F]{6}$/.test(accent)) throw new LandingPageError('accent は #rrggbb の形式で指定してください');
  if (1.05 / (luminance(accent) + 0.05) < 4.5) throw new LandingPageError(`accent（${accent}）は白い文字とのコントラストが足りません（4.5 以上になる濃い色にしてください）`);
  const url = c.url === undefined ? null : absolute(c.url, 'url');
  const ogImage = c.ogImage === undefined ? null : absolute(c.ogImage, 'ogImage');
  const button = (cta: Cta, cls = '') => `<a class="btn${cls}" href="${esc(checkHref(cta.href, `「${cta.label}」`))}">${esc(need(cta.label, 'ボタンの文字'))}</a>`;
  const nonEmpty = <S extends { items: readonly unknown[] }>(section: S | undefined, name: string): S | undefined => { if (section && !section.items.length) throw new LandingPageError(`${name}.items が空です（使わない場合は ${name} ごと省略する）`); return section; };

  const nav: string[] = [];
  const sections: string[] = [];
  let alt = false;
  const section = (id: string, label: string, heading: string, body: string) => {
    nav.push(`<a href="#${id}">${esc(label)}</a>`);
    sections.push(`<section id="${id}"${alt ? ' class="alt"' : ''} aria-labelledby="${id}-h"><div class="wrap"><h2 id="${id}-h">${esc(need(heading, `${id}.heading`))}</h2>${body}</div></section>`);
    alt = !alt;
  };

  alt = true;
  const features = nonEmpty(c.features, 'features');
  if (features) section('features', '特長', features.heading, `<ul class="grid">${features.items.map((f) => `<li class="card">${f.icon ? `<div class="icon" aria-hidden="true">${esc(f.icon)}</div>` : ''}<h3>${esc(f.title)}</h3><p>${text(f.body)}</p></li>`).join('')}</ul>`);
  const steps = nonEmpty(c.steps, 'steps');
  if (steps) section('steps', '導入の流れ', steps.heading, `<ol class="grid steps">${steps.items.map((s) => `<li class="card"><h3>${esc(s.title)}</h3><p>${text(s.body)}</p></li>`).join('')}</ol>`);
  if (c.pricing) {
    if (!c.pricing.plans.length) throw new LandingPageError('pricing.plans が空です');
    section('pricing', '料金', c.pricing.heading, `<ul class="grid">${c.pricing.plans.map((p) => `<li class="card plan${p.highlighted ? ' hl' : ''}"><h3>${esc(p.name)}</h3>${p.description ? `<p>${text(p.description)}</p>` : ''}<div class="price">${esc(p.price)}${p.period ? ` <small>${esc(p.period)}</small>` : ''}</div><ul>${p.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>${button(p.cta, p.highlighted ? '' : ' ghost')}</li>`).join('')}</ul>${c.pricing.note ? `<p class="note" style="text-align:center">${text(c.pricing.note)}</p>` : ''}`);
  }
  const voices = nonEmpty(c.testimonials, 'testimonials');
  if (voices) section('voices', 'お客様の声', voices.heading, `<ul class="grid">${voices.items.map((v) => `<li class="card"><figure><blockquote>${text(v.quote)}</blockquote><figcaption>${esc(v.name)}${v.role ? `（${esc(v.role)}）` : ''}</figcaption></figure></li>`).join('')}</ul>`);
  const faq = nonEmpty(c.faq, 'faq');
  if (faq) section('faq', 'よくある質問', faq.heading, faq.items.map((q) => `<details><summary>${esc(q.question)}</summary><p>${text(q.answer)}</p></details>`).join(''));
  if (c.contact) {
    const fields = c.contact.fields ?? [{ name: 'name', label: 'お名前', required: true }, { name: 'email', label: 'メールアドレス', type: 'email' as const, required: true }, { name: 'message', label: 'お問い合わせ内容', type: 'textarea' as const, required: true }];
    const seen = new Set<string>(['website']);
    const inputs = fields.map((f) => {
      if (!/^[a-zA-Z][\w-]{0,63}$/.test(f.name) || seen.has(f.name)) throw new LandingPageError(`フォームの項目名が不正か重複しています: ${f.name}`);
      seen.add(f.name);
      const type = f.type ?? 'text';
      if (!['text', 'email', 'tel', 'textarea'].includes(type)) throw new LandingPageError(`フォームの種類が不正です: ${String(type)}`);
      const attrs = `id="f-${f.name}" name="${f.name}"${f.required ? ' required' : ''}`;
      const autocomplete = { name: 'name', email: 'email', tel: 'tel', company: 'organization' }[f.name];
      return `<div><label for="f-${f.name}">${esc(f.label)}${f.required ? '<span>必須</span>' : ''}</label>${type === 'textarea' ? `<textarea ${attrs} maxlength="4000"></textarea>` : `<input type="${type}" ${attrs} maxlength="200"${autocomplete ? ` autocomplete="${autocomplete}"` : ''}>`}</div>`;
    });
    // website は人には見えない項目（自動投稿よけ）。値が入っていたら受信側で捨てる
    section('contact', 'お問い合わせ', c.contact.heading, `${c.contact.lead ? `<p style="text-align:center">${text(c.contact.lead)}</p>` : ''}<form method="post" action="${esc(checkHref(c.contact.action, 'フォームの送信先'))}">${inputs.join('')}<div class="hp" aria-hidden="true"><label for="f-website">このまま空にしてください</label><input type="text" id="f-website" name="website" tabindex="-1" autocomplete="off"></div>${c.contact.privacyHref ? `<p class="note"><a href="${esc(checkHref(c.contact.privacyHref, 'プライバシーポリシー'))}">プライバシーポリシー</a>に同意のうえ送信してください。</p>` : ''}<button class="btn" type="submit">${esc(c.contact.submitLabel ?? '送信する')}</button></form>`);
  }

  const jsonLd = faq ? JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.items.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })) }).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') : null;
  const year = c.footer ? `<span>© ${esc(c.footer.company)}</span>` : '';
  return [
    '<!doctype html>',
    `<html lang="${lang}">`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>${esc(c.title)}</title>`,
    `<meta name="description" content="${esc(c.description)}">`,
    url ? `<link rel="canonical" href="${esc(url)}">` : '',
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${esc(c.title)}">`,
    `<meta property="og:description" content="${esc(c.description)}">`,
    url ? `<meta property="og:url" content="${esc(url)}">` : '',
    ogImage ? `<meta property="og:image" content="${esc(ogImage)}">` : '',
    `<meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}">`,
    `<style>${css(accent)}</style>`,
    jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : '',
    '</head>',
    '<body>',
    '<a class="skip" href="#main">本文へ移動</a>',
    `<header><div class="wrap"><a class="brand" href="#top">${esc(c.brand)}</a>${button(c.hero.cta, ' small')}</div></header>`,
    '<main id="main">',
    `<section class="hero" id="top"><div class="wrap"><h1>${text(c.hero.heading)}</h1>${c.hero.lead ? `<p class="lead">${text(c.hero.lead)}</p>` : ''}<div class="actions">${button(c.hero.cta)}${c.hero.secondaryCta ? button(c.hero.secondaryCta, ' ghost') : ''}</div>${c.hero.note ? `<p class="note">${text(c.hero.note)}</p>` : ''}</div></section>`,
    ...sections,
    '</main>',
    c.footer ? `<footer><div class="wrap">${year}<nav aria-label="フッター">${(c.footer.links ?? []).map((l) => `<a href="${esc(checkHref(l.href, `「${l.label}」`))}">${esc(l.label)}</a>`).join('')}</nav></div></footer>` : '',
    '</body>',
    '</html>',
  ].filter(Boolean).join('\n');
}

/** この LP を配信するときに付けられる Content-Security-Policy（スクリプトなし・外部読み込みなし）。 */
export const LANDING_PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' https: data:; form-action 'self' https:; base-uri 'none'; frame-ancestors 'none'";
