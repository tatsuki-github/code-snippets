# dmarc-report

メール到達性の改善とDMARCレポート設定の依頼から、受信側の集計レポートを確認する処理を切り出したダミー案件です。 [募集要項](https://www.freelancer.com/projects/network-administration/configure-dns-for-email-deliverability)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/report.xml
```

架空のレポート10通を集計し、アラインメント成立7通・不成立3通を出力します。適用処置も別軸で集計します。

解凍済みの集計XML1件が対象です。RFC 9990の名前空間付きと旧来の名前空間なしの形式を読み取ります。XMLの全項目の検証や、複数受信者のレポートの重複排除は別工程です。 [仕様](https://www.rfc-editor.org/rfc/rfc9990.html)

変換・検証は `dmarcAggregate` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
