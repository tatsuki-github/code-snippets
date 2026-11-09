import { parseWxr, phpUnserialize, rewriteWxrContent } from './wxrParse';

const xml = `<?xml version="1.0"?><rss xmlns:wp="http://wordpress.org/export/1.2/" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>日記</title><link>https://blog.example.com</link>
<item><title>桜</title><link>https://blog.example.com/%e6%a1%9c/</link><wp:post_id>1</wp:post_id><wp:post_name><![CDATA[%e6%a1%9c]]></wp:post_name><wp:status>publish</wp:status><wp:post_type>post</wp:post_type>
<wp:post_date_gmt>2026-04-01 03:00:00</wp:post_date_gmt><content:encoded><![CDATA[<p>満開</p>]]></content:encoded>
<wp:postmeta><wp:meta_key>price</wp:meta_key><wp:meta_value><![CDATA[a:1:{s:2:"jp";s:6:"日本";}]]></wp:meta_value></wp:postmeta></item></channel></rss>`;
const wxr = parseWxr(xml);
console.log(wxr.site.title, wxr.items[0]!.slug, wxr.items[0]!.dateGmt); // 日記 %e6%a1%9c 2026-04-01T03:00:00Z
console.log(wxr.items[0]!.meta.price); // { jp: '日本' }（PHP のシリアライズ値を展開）
console.log(phpUnserialize('a:2:{i:0;s:1:"a";i:1;i:5;}')); // [ 'a', 5 ]
const rewritten = rewriteWxrContent(xml, new Map([[1, '<p>整えた本文</p>']]));
console.log(rewritten.replaced, parseWxr(rewritten.xml).items[0]!.content); // 1 <p>整えた本文</p>（本文以外は変わらない）
