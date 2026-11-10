# document-ai-contract-field-proof

契約書などの抽出候補を、ページ原文と項目別の形式に照らして確認します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/PDF-Data-Extraction-Specialist-OCR-and-Structured-Output_~022115338339970462459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

明示的な項目ラベルに続く日付・日数を扱います。契約の解釈と採否は担当者の確認工程で行います。 [公式仕様](https://cloud.google.com/document-ai/docs/handle-response)

スニペットは `docFieldEvidence` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
