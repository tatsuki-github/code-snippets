# fhir-bulk-download-manifest

FHIR Bulk Dataの完了応答からNDJSON成果物とエラー出力を分け、取得先とトークン送付先を照合します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Healthcare-Integration-Developer-HL7-FHIR-EHR-Legacy-Systems_~022118621749943954565/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

完了応答のoutputとerrorに限定します。HTTP側ではURLのリダイレクトを禁止し、エラー成果物があれば取り込み前に確認します。 [公式仕様](https://www.hl7.org/fhir/uv/bulkdata/STU2/export.html)

スニペットは `fhirBulkManifest` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
