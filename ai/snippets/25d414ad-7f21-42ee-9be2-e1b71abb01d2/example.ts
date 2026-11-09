import { buildLinkMap, expandShortcodes, rewriteInternalLinks } from './wpContent';

const html = '<p>[caption id="a" align="aligncenter"]<img src="/x.jpg" alt=""> 桜[/caption] [contact-form-7 id=5]</p><a href="https://blog.example.com/2026/05/hello/">前の記事</a>';
const step1 = expandShortcodes(html);
console.log(step1.text); // caption は wp:image ブロックのマークアップに。contact-form-7 はそのまま
console.log(step1.unknown); // { 'contact-form-7': 1 }（置き換え先は人が決める）
const map = buildLinkMap([{ id: 1, type: 'post', status: 'publish', link: 'https://blog.example.com/2026/05/hello/' }], (i) => `/posts/hello-${i.id}`, ['https://blog.example.com']);
console.log(rewriteInternalLinks(step1.text, map).html.includes('href="/posts/hello-1"')); // true
