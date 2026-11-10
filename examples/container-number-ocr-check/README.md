# container-number-ocr-check

コンテナ番号を正規化し、OCRで読み取った番号のチェックディジットを照合します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Remote-Logistics-Coordinator-Ocean-Freight-QuickBooks-Desktop-Enterprise_~022112956412188554960/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

ISO 6346のU・J・Z区分を対象にします。所有者の登録や現物との同一性は別途確認します。 [公式仕様](https://www.bic-code.org/check-digit-calculator/)

スニペットは `iso6346Container` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
