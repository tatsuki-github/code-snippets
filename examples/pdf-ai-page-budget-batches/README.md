# pdf-ai-page-budget-batches

文書AIに渡すページを原順序のまま分割し、トークンと画像サイズの上限を同時に守ります。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/PDF-Data-Extraction-Specialist-OCR-and-Structured-Output_~022115338339970462459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

各ページの見積値はモデルと解像度に合わせて入力します。単独でも上限を超えるページは再処理に回します。 [公式仕様](https://cloud.google.com/document-ai/limits)

スニペットは `docAiPageBatches` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
