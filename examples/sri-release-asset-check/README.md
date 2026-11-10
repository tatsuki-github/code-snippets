# sri-release-asset-check

配信前の静的アセットをSRIメタデータと比較し、指定された最強のハッシュだけで判定します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

ローカルのバイト列検査です。CORSやブラウザの読込条件は別途確認します。オプション付きのメタデータは扱いません。 [公式仕様](https://www.w3.org/TR/sri/)

スニペットは `sriAssetIntegrity` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
