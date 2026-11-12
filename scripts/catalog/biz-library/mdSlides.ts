/**
 * Markdown から、1 ファイルで開けるスライド（HTML）を作る。外部ライブラリ・外部ファイルなしで、キー操作・目次なしの連番・印刷（1 枚 1 ページの PDF）に対応する。
 * 提案・報告・勉強会の資料を、原稿（Markdown）のまま版管理して配る用途に使う。区切りは行頭の `---`、`Note:` 以降は発表者メモ（画面には出さない）。
 * Markdown は安全な一部だけを変換する（見出し・段落・箇条書き・番号・引用・コード・表・強調・リンク・画像）。HTML の直書きはすべて文字として表示する。
 * 図形の作図・アニメーション・発表者ビュー・PowerPoint 形式の出力は扱わない。
 */
export type SlideOptions = { title?: string; lang?: string; theme?: 'light' | 'dark'; /** 全スライドの下に出す文字（会社名・機密区分など）。 */ footer?: string; /** 強調色（#rrggbb）。 */ accent?: string };
export type Slide = { html: string; notes: string; /** 最初の見出しの文字（目次・タイトル用）。 */ heading: string | null };
export class SlideError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SlideError';
  }
}

const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** リンク先として許可する URL（http / https / mailto / ページ内 / 相対パス）。javascript: などは不可。 */
function safeHref(url: string): string | null {
  const u = url.trim();
  if (!u || /[\u0000-\u001f\s\\]/.test(u) || u.startsWith('//')) return null; // //host や /\\host は別サイトへのリンクになる
  if (/^(https?:\/\/|mailto:)/i.test(u)) return u;
  return /^[a-z][a-z0-9+.-]*:/i.test(u) ? null : u; // スキームなしはページ内・相対パスとして許可
}
/** 画像として許可する URL（http / https / data:image の png・jpeg・gif・webp / 相対パス）。SVG の data URI は不可。 */
function safeImage(url: string): string | null {
  const u = url.trim();
  if (/^data:/i.test(u)) return /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : null;
  const href = safeHref(u);
  return href && !/^mailto:/i.test(href) && !href.startsWith('#') ? href : null;
}

/** 行内の記法（コード・画像・リンク・太字・斜体）を HTML にする。 */
export function inlineToHtml(text: string): string {
  const out: string[] = [];
  let rest = text;
  // コードを先に取り出し、中身が他の記法として解釈されないようにする
  const pattern = /`([^`]+)`|!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)/;
  const emphasis = (s: string) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>').replace(/~~([^~]+)~~/g, '<del>$1</del>');
  for (let m = pattern.exec(rest); m; m = pattern.exec(rest)) {
    out.push(emphasis(rest.slice(0, m.index)));
    if (m[1] !== undefined) out.push(`<code>${esc(m[1])}</code>`);
    else if (m[3] !== undefined) { const src = safeImage(m[3]); out.push(src ? `<img src="${esc(src)}" alt="${esc(m[2] ?? '')}">` : esc(m[0])); }
    else { const href = safeHref(m[5]!); out.push(href ? `<a href="${esc(href)}"${/^https?:/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${emphasis(m[4]!)}</a>` : esc(m[0])); }
    rest = rest.slice(m.index + m[0].length);
  }
  out.push(emphasis(rest));
  return out.join('');
}

const tableCells = (line: string) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));

/** Markdown（安全な一部）を HTML にする。HTML の直書きは文字として表示する。 */
export function markdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  const listItem = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
  const startsBlock = (l: string) => /^(#{1,6}\s|```|>|\s*([-*+]|\d{1,9}[.)])\s)/.test(l) || /^\s*\|.*\|\s*$/.test(l);
  function list(indent: number): string {
    const ordered = /\d/.test(listItem.exec(lines[i]!)![2]!);
    const items: string[] = [];
    while (i < lines.length) {
      const m = listItem.exec(lines[i]!);
      if (!m) break;
      const depth = m[1]!.length;
      if (depth < indent) break;
      if (depth > indent) { items[items.length - 1] += list(depth); continue; }
      if (/\d/.test(m[2]!) !== ordered) break;
      const task = /^\[([ xX])\]\s+(.*)$/.exec(m[3]!);
      items.push(task ? `${task[1] === ' ' ? '☐' : '☑'} ${inlineToHtml(task[2]!)}` : inlineToHtml(m[3]!));
      i++;
    }
    const tag = ordered ? 'ol' : 'ul';
    return `<${tag}>${items.map((x) => `<li>${x}</li>`).join('')}</${tag}>`;
  }
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) { i++; continue; }
    const fence = /^```\s*([\w+-]*)\s*$/.exec(line);
    if (fence) {
      const body: string[] = [];
      for (i++; i < lines.length && !/^```\s*$/.test(lines[i]!); i++) body.push(lines[i]!);
      i++; // 閉じの ```（なければ末尾まで）
      out.push(`<pre><code${fence[1] ? ` class="language-${esc(fence[1])}"` : ''}>${esc(body.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) { out.push(`<h${heading[1]!.length}>${inlineToHtml(heading[2]!)}</h${heading[1]!.length}>`); i++; continue; }
    if (line.startsWith('>')) {
      const body: string[] = [];
      for (; i < lines.length && lines[i]!.startsWith('>'); i++) body.push(lines[i]!.replace(/^>\s?/, ''));
      out.push(`<blockquote>${markdownToHtml(body.join('\n'))}</blockquote>`);
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) {
      const head = tableCells(line);
      const align = tableCells(lines[i + 1]!).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : ''));
      const cell = (tag: string, c: string, k: number) => `<${tag}${align[k] ? ` style="text-align:${align[k]}"` : ''}>${inlineToHtml(c)}</${tag}>`;
      const rows: string[] = [];
      for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]!); i++) rows.push(`<tr>${head.map((_, k) => cell('td', tableCells(lines[i]!)[k] ?? '', k)).join('')}</tr>`);
      out.push(`<table><thead><tr>${head.map((c, k) => cell('th', c, k)).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`);
      continue;
    }
    if (listItem.test(line)) { out.push(list(listItem.exec(line)![1]!.length)); continue; }
    const para: string[] = [];
    for (; i < lines.length && lines[i]!.trim() && (para.length === 0 || !startsBlock(lines[i]!)); i++) para.push(lines[i]!.trim());
    out.push(`<p>${para.map(inlineToHtml).join('<br>')}</p>`);
  }
  return out.join('\n');
}

/** Markdown をスライドごとに分ける（コードブロックの中の --- では分けない）。 */
export function parseSlides(markdown: string): Slide[] {
  const chunks: string[][] = [[]];
  let inFence = false;
  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^```/.test(line)) inFence = !inFence;
    if (!inFence && /^---+\s*$/.test(line)) chunks.push([]);
    else chunks[chunks.length - 1]!.push(line);
  }
  return chunks.filter((c) => c.some((l) => l.trim())).map((c) => {
    const noteAt = c.findIndex((l) => /^Note:\s*/i.test(l));
    const body = (noteAt < 0 ? c : c.slice(0, noteAt)).join('\n');
    const notes = noteAt < 0 ? '' : [c[noteAt]!.replace(/^Note:\s*/i, ''), ...c.slice(noteAt + 1)].join('\n').trim();
    const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/m.exec(body.replace(/```[\s\S]*?```/g, ''))?.[1] ?? null;
    return { html: markdownToHtml(body), notes, heading };
  });
}

const css = (accent: string, dark: boolean) => `
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:${dark ? '#000' : '#888'}}
body{font-family:'Hiragino Sans','Yu Gothic','Meiryo','Noto Sans JP',system-ui,sans-serif;color:${dark ? '#f2f2f2' : '#1a1a1a'}}
.slide{position:absolute;inset:0;margin:auto;width:min(100vw,177.78vh);height:min(56.25vw,100vh);padding:5% 6%;background:${dark ? '#16181d' : '#fff'};font-size:min(2.6vw,4.6vh);line-height:1.5;display:none;flex-direction:column;justify-content:center;overflow:hidden}
.slide.on{display:flex}
h1{font-size:2em;margin:0 0 .4em;line-height:1.25}h2{font-size:1.5em;margin:0 0 .5em;border-left:.25em solid ${accent};padding-left:.4em;line-height:1.3}h3{font-size:1.15em;margin:.4em 0}
.slide.title{text-align:center;align-items:center}.slide.title h1{border-bottom:.1em solid ${accent};padding-bottom:.2em}
p{margin:.4em 0}ul,ol{margin:.3em 0;padding-left:1.4em}li{margin:.2em 0}
a{color:${accent}}strong{color:${accent}}
code{font-family:ui-monospace,'SFMono-Regular',Consolas,monospace;background:${dark ? '#2a2d35' : '#f1f1f1'};padding:.05em .3em;border-radius:.2em;font-size:.9em}
pre{margin:.5em 0;padding:.7em 1em;background:${dark ? '#0d0e11' : '#f5f5f5'};border-radius:.3em;overflow:auto;font-size:.7em;line-height:1.45}pre code{background:none;padding:0;font-size:1em}
blockquote{margin:.5em 0;padding-left:1em;border-left:.2em solid ${dark ? '#555' : '#ccc'};color:${dark ? '#bbb' : '#555'}}
table{border-collapse:collapse;font-size:.85em}th,td{border:1px solid ${dark ? '#555' : '#bbb'};padding:.25em .7em}th{background:${dark ? '#2a2d35' : '#f1f1f1'}}
img{max-width:100%;max-height:60vh;object-fit:contain}
.foot{position:absolute;left:6%;right:6%;bottom:2.5%;display:flex;justify-content:space-between;font-size:.5em;color:${dark ? '#999' : '#777'}}
.bar{position:fixed;left:0;bottom:0;height:3px;background:${accent};transition:width .2s}
@page{size:338.67mm 190.5mm;margin:0}
@media print{html,body{height:auto;background:none}.slide{display:flex;position:relative;width:338.67mm;height:190.5mm;font-size:8.8mm;break-after:page;margin:0}.bar{display:none}}
`.trim().replace(/\n/g, '');

// 操作: → / Space / PageDown / クリックで次、← / PageUp で前、Home / End、URL の #番号 で位置を共有
const SCRIPT = "(function(){var s=document.querySelectorAll('.slide'),b=document.querySelector('.bar'),i=0;function go(n){i=Math.max(0,Math.min(s.length-1,n));for(var k=0;k<s.length;k++)s[k].classList.toggle('on',k===i);b.style.width=(s.length>1?i/(s.length-1)*100:100)+'%';if(location.hash!=='#'+(i+1))history.replaceState(null,'','#'+(i+1))}function h(){go((parseInt(location.hash.slice(1),10)||1)-1)}document.addEventListener('keydown',function(e){if(e.ctrlKey||e.metaKey||e.altKey)return;var k=e.key;if(k==='ArrowRight'||k==='PageDown'||k===' '||k==='Enter'){e.preventDefault();go(i+1)}else if(k==='ArrowLeft'||k==='PageUp'||k==='Backspace'){e.preventDefault();go(i-1)}else if(k==='Home')go(0);else if(k==='End')go(s.length-1);else if(k==='f'&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen()});document.addEventListener('click',function(e){if(e.target.closest('a'))return;go(i+(e.clientX<innerWidth/3?-1:1))});addEventListener('hashchange',h);h()})();";

/** スライドの HTML（1 ファイル）を作る。 */
export function renderSlides(markdown: string, options: SlideOptions = {}): string {
  const slides = parseSlides(markdown);
  if (!slides.length) throw new SlideError('スライドがありません');
  const accent = options.accent ?? '#0b6bcb';
  if (!/^#[0-9a-fA-F]{6}$/.test(accent)) throw new SlideError('accent は #rrggbb の形式で指定してください');
  const lang = options.lang ?? 'ja';
  if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(lang)) throw new SlideError(`lang が不正です: ${lang}`);
  const title = options.title ?? slides[0]!.heading ?? 'スライド';
  const sections = slides.map((s, i) => {
    // 見出しだけ（＋短い文）のスライドは表紙・章扉として中央に置く
    const isTitle = /^<h1>/.test(s.html) && !/<(ul|ol|pre|table|h2|blockquote)/.test(s.html);
    return `<section class="slide${isTitle ? ' title' : ''}${i === 0 ? ' on' : ''}" aria-label="${i + 1} / ${slides.length}">\n${s.html}\n<div class="foot"><span>${esc(options.footer ?? '')}</span><span>${i + 1} / ${slides.length}</span></div>${s.notes ? `\n<!-- 発表者メモ: ${esc(s.notes).replace(/--/g, '- -')} -->` : ''}\n</section>`;
  });
  return [
    '<!doctype html>',
    `<html lang="${lang}">`,
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title.replace(/[*`_~]/g, ''))}</title><style>${css(accent, options.theme === 'dark')}</style></head>`,
    '<body>',
    ...sections,
    '<div class="bar"></div>',
    `<script>${SCRIPT}</script>`,
    '</body></html>',
  ].join('\n');
}
