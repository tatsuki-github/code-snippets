# document-ai-intake-dedupe

同じ文書の再受領、同一番号の内容変更、同一バイトの再利用を別々に扱います。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/PDF-Data-Extraction-Specialist-OCR-and-Structured-Output_~022115338339970462459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

SHA256は受領ファイルからサーバーで計算します。受付番号の一意性と索引更新は永続層で保証します。 [公式仕様](https://www.rfc-editor.org/rfc/rfc9530.html)

スニペットは `docAiIntakeIdentity` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
