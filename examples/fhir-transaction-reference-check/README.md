# fhir-transaction-reference-check

FHIRの新規作成トランザクションでローカルUUID参照を照合し、参照が欠けたBundleを送信前に検出します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Healthcare-Integration-Developer-HL7-FHIR-EHR-Legacy-Systems_~022118621749943954565/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

R4のPOSTによる新規作成だけを扱います。FHIRプロファイルや臨床内容の検証、サーバーへの送信は利用先で行います。 [公式仕様](https://hl7.org/fhir/R4/bundle.html)

スニペットは `fhirTransactionLinks` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
