import { markdownToHtml } from './markdown';

const md = `# 見出し

段落に *強調*・**太字**・\`コード\`・[リンク](https://example.com "タイトル")。

- 項目 1
- 項目 2
  1. 入れ子の番号つき

| 品名 | 価格 |
|:--|--:|
| りんご | 120 |

\`\`\`js
console.log("<escaped>");
\`\`\`
`;
console.log(markdownToHtml(md)); // 生の HTML は文字として表示される（<script> などは動かない）

// 危険な入力でも安全: 生の HTML は文字になり、javascript: の URL は無効になる
console.log(markdownToHtml('<script>alert(1)</script> [x](javascript:alert(1))'));
// <p>&lt;script&gt;alert(1)&lt;/script&gt; <a href="">x</a></p>

// 信頼できる入力（自分で書いた文章）だけ、生の HTML を通せる
console.log(markdownToHtml('<div class="note">**注意**</div>', { html: true }));
