# gs1-product-link

SAPの商品コードをGS1に対応させる公開募集から、商品識別子とロット・シリアルのURL生成を切り出したダミー案件です。 [募集要項](https://www.upwork.com/freelance-jobs/apply/SAP-GS1-Barcoding-Implementation_~022117903694450049769/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

GTINのチェックディジットを確認して14桁に揃え、GTIN・ロット・シリアルの順に商品リンクを生成します。サンプルはロット内のスラッシュとシリアル内のパーセント記号が、区切りやエスケープとして誤解されないことを確認します。対象は商品リンクの生成までです。 [公式仕様](https://ref.gs1.org/standards/digital-link/uri-syntax/)

処理は `gs1ProductLink` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
