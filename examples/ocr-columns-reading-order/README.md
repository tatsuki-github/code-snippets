# ocr-columns-reading-order

順不同のOCRブロックを、ページ、列、行、横位置の順で並べてモデルへ渡します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/PDF-Data-Extraction-Specialist-OCR-and-Structured-Output_~022115338339970462459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

OCRから列番号とブロック座標が得られる場合を対象にします。表構造や縦書きの復元は別工程です。 [公式仕様](https://cloud.google.com/document-ai/docs/handle-response)

スニペットは `ocrReadingOrder` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
