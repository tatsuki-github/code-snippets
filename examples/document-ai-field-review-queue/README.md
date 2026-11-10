# document-ai-field-review-queue

OCRとテキスト抽出が食い違う項目や、根拠が足りない必須項目をレビューへ回します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/PDF-Data-Extraction-Specialist-OCR-and-Structured-Output_~022115338339970462459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

閾値は検証データで調整し、候補は抽出元を分けて入力します。自動承認は設定済み項目に限定します。 [公式仕様](https://cloud.google.com/document-ai/docs/handle-response)

スニペットは `docAiFieldReview` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
