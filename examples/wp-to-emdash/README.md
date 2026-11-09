# wp-to-emdash(WordPress から EmDash への移行: 監査・リダイレクト・本文の前処理・取り込み後の補完・突き合わせ)

「WordPress を EmDash に移行する案件」を想定した、59 本目のダミー案件。**CLI とテスト**まで(EmDash への実際の書き込みは含みません。出力を公式の取り込みと `content_update` に渡します)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)、手順は [docs/移行手順.md](docs/移行手順.md)。

- パイプライン: `src/pipeline.ts`(`plan`・`verify`・`sourceInventory`)、CLI: `src/cli.ts`
- 部品(MCP で取得したスニペット): `src/lib/` の `wxrParse`・`wpMigrationAudit`・`wpRedirects`・`wpContent`・`wpSlugs`・`wpEmdashPatch`・`inventoryDiff`
- サンプル: `samples/site.xml`(日本語サイトの WXR)、`samples/config.json`(設定の例)

## 動かす

```bash
npm ci
npm test         # 16 件
npm run build    # dist/cli.js
node dist/cli.js audit samples/site.xml                                   # 移行前の監査
node dist/cli.js plan samples/site.xml --config samples/config.json --out out   # 成果物を out/ に
node dist/cli.js verify samples/site.xml target.json --config samples/config.json   # 移行後の突き合わせ
```

## 成果物(`plan`)
| ファイル | 内容 |
|---|---|
| `audit.md` | 注意点(重大度・件数)・カスタムフィールド |
| `prepared.xml` | ショートコードの展開と内部リンクの書き換えをした WXR(公式の取り込みへ渡す) |
| `redirects.seed.json` / `_redirects` / `redirects.csv` | 旧 URL → 新 URL(seed の `redirects`、Cloudflare、CSV) |
| `redirects.query-rules.json` | `?p=123` など、パスだけの規則にできないもの(ホスト側の規則で) |
| `redirects.issues.json` | 規則の問題・作らなかった理由 |
| `patches.jsonl` | 取り込み後に `content_update` で当てる更新(slug・data・publishedAt・seo・taxonomies・bylines)。`lookup` に元と整形後のスラッグ |
| `slugs.csv` | スラッグの計画(変更の理由つき) |

## 未実装・制約
- EmDash への書き込み(取り込み・`content_update`・リダイレクトの登録)は行わない。手順は [docs/移行手順.md](docs/移行手順.md)
- 公式の取り込みの挙動(WXR でカスタムフィールドが写らない、日本語スラッグが %エンコードのまま入る可能性など)は公式ドキュメントとソースに基づく。**実環境での試験の取り込みで確認すること**
- ページビルダー・動的ブロック・フォームの再構築、メニュー、コメントは対象外(監査で件数を出す)
