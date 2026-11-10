# seo-sitemap

WebサイトのテクニカルSEO改修から、正規URLを並べたサイトマップの生成を切り出したダミー案件です。 [募集要項](https://www.upwork.com/freelance-jobs/apply/HTML-CSS-JavaScript-Developer-Needed-Website-Fixes-Technical-SEO-Content-Implementation_~022118775010438782708/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/pages.json
```

サンプルは同一オリジンの2ページをUTF-8のXMLに出力し、URLのクエリにある `&` をエスケープします。`lastModified` はページの実際の更新日を渡します。

サイトルートに置く単一ファイルが対象です。正規URLは入力で確定済みとし、別オリジン、重複、URL長、件数、50 MiBの上限を検査します。 [仕様](https://www.sitemaps.org/protocol.html)

変換・検証は `sitemapXml` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
