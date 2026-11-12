import { describe, expect, it } from 'vitest';
import { checkHref, LandingPageError, renderLandingPage, type LandingContent } from './landingPage';

const base: LandingContent = {
  title: '題名',
  description: '説明文',
  brand: 'ブランド',
  hero: { heading: '見出し\n2 行目', cta: { label: '申し込む', href: '#contact' } },
};
const full: LandingContent = {
  ...base,
  url: 'https://example.com/lp',
  ogImage: 'https://example.com/og.png',
  hero: { ...base.hero, lead: '補足', secondaryCta: { label: '資料', href: '/doc.pdf' }, note: '無料' },
  features: { heading: '特長', items: [{ title: '速い', body: '説明', icon: '⚡' }] },
  steps: { heading: '流れ', items: [{ title: '申込', body: '1 分' }] },
  pricing: { heading: '料金', plans: [{ name: 'A', price: '¥1,000', period: '/ 月', features: ['x'], cta: { label: '選ぶ', href: 'https://pay.example.com/a?p=1&q=2' }, highlighted: true }] },
  testimonials: { heading: '声', items: [{ quote: '助かった', name: '山田', role: '店長' }] },
  faq: { heading: '質問', items: [{ question: '解約は？ </script><script>alert(1)</script>', answer: 'いつでも & 無料' }] },
  contact: { heading: '問い合わせ', action: '/api/contact', privacyHref: '/privacy' },
  footer: { company: '会社', links: [{ label: '規約', href: '/terms' }] },
};

describe('landingPage', () => {
  it('最小の内容: 1 ページとして成立し、使わない区画は出ない', () => {
    const html = renderLandingPage(base);
    expect(html.startsWith('<!doctype html>\n<html lang="ja">')).toBe(true);
    expect(html).toContain('<meta name="viewport" content="width=device-width,initial-scale=1">');
    expect(html).toContain('<title>題名</title>');
    expect(html).toContain('<meta name="description" content="説明文">');
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html).toContain('<h1>見出し<br>2 行目</h1>');
    expect(html).not.toMatch(/<h2|<form|<footer|<script|canonical|og:image/);
    expect(html).toContain('<meta name="twitter:card" content="summary">');
    expect(html.match(/<main /g)).toHaveLength(1);
    expect(renderLandingPage(base)).toBe(html);
  });

  it('全区画: 見出しの階層・フォーム・OGP・構造化データ', () => {
    const html = renderLandingPage(full);
    expect([...html.matchAll(/<section id="([a-z]+)"/g)].map((m) => m[1])).toEqual(['features', 'steps', 'pricing', 'voices', 'faq', 'contact']);
    expect(html.match(/<h2 /g)).toHaveLength(6);
    for (const id of ['features', 'steps', 'pricing', 'voices', 'faq', 'contact']) expect(html).toContain(`aria-labelledby="${id}-h"><div class="wrap"><h2 id="${id}-h">`);
    expect(html).toContain('<link rel="canonical" href="https://example.com/lp">');
    expect(html).toContain('<meta property="og:image" content="https://example.com/og.png">');
    expect(html).toContain('content="summary_large_image"');
    expect(html).toContain('href="https://pay.example.com/a?p=1&amp;q=2"');
    expect(html).toContain('<form method="post" action="/api/contact">');
    expect(html).toContain('<label for="f-email">メールアドレス<span>必須</span></label><input type="email" id="f-email" name="email" required maxlength="200" autocomplete="email">');
    expect(html).toContain('name="website" tabindex="-1"'); // 自動投稿よけ
    expect(html).toContain('<details><summary>');
    // 構造化データは script を閉じられず、JSON として読める
    const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1]!;
    expect(ld).not.toContain('<');
    expect(JSON.parse(ld).mainEntity[0]).toEqual({ '@type': 'Question', name: '解約は？ </script><script>alert(1)</script>', acceptedAnswer: { '@type': 'Answer', text: 'いつでも & 無料' } });
    expect(html.match(/<script/g)).toHaveLength(1);
  });

  it('文章をエスケープする', () => {
    const evil = '<img src=x onerror=alert(1)>"\'&';
    const html = renderLandingPage({ ...full, title: evil, description: evil, brand: evil, hero: { heading: evil, lead: evil, cta: { label: evil, href: '#a' }, note: evil }, features: { heading: evil, items: [{ title: evil, body: evil, icon: evil }] }, footer: { company: evil, links: [{ label: evil, href: '/a' }] } });
    expect(html).not.toContain('<img');
    expect(html).toContain('<meta name="description" content="&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;">');
    const tags = new Set([...html.matchAll(/<\/?([a-zA-Z0-9]+)/g)].map((m) => m[1]!.toLowerCase()));
    for (const t of tags) expect(['html', 'head', 'meta', 'title', 'link', 'style', 'script', 'body', 'a', 'header', 'div', 'main', 'section', 'h1', 'h2', 'h3', 'p', 'ul', 'ol', 'li', 'figure', 'blockquote', 'figcaption', 'details', 'summary', 'form', 'label', 'span', 'input', 'textarea', 'button', 'footer', 'nav', 'small', 'br']).toContain(t);
  });

  it('リンク先の検査', () => {
    for (const ok of ['https://example.com/a', 'http://example.com', 'mailto:info@example.com', 'tel:+81-96-000-0000', '#contact', '/path', './a.html', 'a/b?c=1']) expect(checkHref(ok)).toBe(ok);
    for (const bad of ['javascript:alert(1)', 'JavaScript:alert(1)', ' javascript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'vbscript:x', '//evil.example', '/\\evil.example', 'https://', 'tel:abc', '', 'a b']) expect(() => checkHref(bad)).toThrow(LandingPageError);
    expect(() => renderLandingPage({ ...base, hero: { ...base.hero, cta: { label: '押す', href: 'javascript:alert(1)' } } })).toThrow(/「押す」/);
    expect(() => renderLandingPage({ ...full, contact: { heading: 'x', action: 'javascript:x' } })).toThrow(LandingPageError);
    expect(() => renderLandingPage({ ...base, url: 'http://example.com/' })).toThrow(/https/);
    expect(() => renderLandingPage({ ...base, ogImage: 'https://example.com/a.png"><script>' })).toThrow(LandingPageError);
  });

  it('不正な内容は例外（空の必須項目・空の区画・読みにくい色・項目名）', () => {
    for (const patch of [{ title: ' ' }, { description: '' }, { brand: '' }, { lang: 'ja"><x' }, { accent: 'blue' }, { accent: '#ffff00' }, { accent: '#66aaff' }, { features: { heading: 'x', items: [] } }, { faq: { heading: 'x', items: [] } }, { pricing: { heading: 'x', plans: [] } }, { features: { heading: ' ', items: [{ title: 'a', body: 'b' }] } }]) expect(() => renderLandingPage({ ...base, ...patch } as LandingContent)).toThrow(LandingPageError);
    expect(() => renderLandingPage({ ...base, hero: { heading: '', cta: base.hero.cta } })).toThrow(LandingPageError);
    for (const name of ['a b', '1a', 'x"y', 'website']) expect(() => renderLandingPage({ ...base, contact: { heading: 'x', action: '/a', fields: [{ name, label: 'l' }] } })).toThrow(LandingPageError);
    expect(() => renderLandingPage({ ...base, contact: { heading: 'x', action: '/a', fields: [{ name: 'a', label: 'l' }, { name: 'a', label: 'm' }] } })).toThrow(/重複/);
    expect(renderLandingPage({ ...base, accent: '#b91c1c' })).toContain('#b91c1c');
  });
});
