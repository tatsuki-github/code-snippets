# rss-ingest

複数ソースからの情報集約の依頼から、RSSフィードを共通の記事一覧にする処理を切り出したダミー案件です。 [募集要項](https://www.freelancer.com.ar/projects/api-developmet/custom-multi-source-aggregator)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/a.xml samples/b.xml
```

2フィードから記事2件を採用し、同じURLの再掲1件と、URLもGUIDもない項目1件を別々に数えます。

RSS 2.0の取得済みXMLが対象です。URLはフィード間、GUIDは同一フィード内で照合し、先に読み込んだ記事を優先します。本文HTMLとネットワーク取得は別工程です。 [仕様](https://www.rssboard.org/rss-2-0-3)

変換・検証は `rssArticles` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
