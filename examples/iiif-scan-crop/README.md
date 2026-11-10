# iiif-scan-crop

デジタルアーカイブの画像で、元画像の範囲に収まるIIIF切り抜きURLを作ります。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

ピクセル単位の領域と幅指定に対応するImage API 3サービスが対象です。info.jsonからサーバーの対応機能を確認してから使います。 [公式仕様](https://iiif.io/api/image/3.0/#region)

スニペットは `iiifImageCrop` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
