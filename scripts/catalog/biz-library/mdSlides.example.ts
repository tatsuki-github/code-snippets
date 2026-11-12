import { writeFile } from 'node:fs/promises';
import { parseSlides, renderSlides } from './mdSlides';

const markdown = `
# 在庫管理システム刷新のご提案

2026年4月 / 株式会社サンプル開発

Note: 最初に、今日決めたいこと（範囲と開始時期）を伝える。

---

## 現状の課題

- 棚卸しに **毎月 3 日** かかっている
- 在庫の数字が、店舗と EC で合わない
  - 手入力の転記が 1 日 2 回
- 欠品の把握が翌朝になる

---

## 費用と期間

| 段階 | 内容 | 期間 | 費用 |
|---|---|---:|---:|
| 1 | 入出庫の記録 | 2 か月 | 180 万円 |
| 2 | EC との連携 | 1 か月 | 90 万円 |

詳しくは [見積書](./estimate.html) を参照。
`;

await writeFile('proposal.html', renderSlides(markdown, { footer: '社外秘', theme: 'light' }));
// ブラウザで開いて → キーで進む。印刷（PDF に保存）すると 1 枚 1 ページになる
console.log(parseSlides(markdown).map((s) => s.heading)); // 目次の確認: ['在庫管理システム刷新のご提案', '現状の課題', '費用と期間']
