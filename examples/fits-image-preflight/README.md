# fits-image-preflight

天体画像のFITSヘッダーから軸長、格納位置、必要なデータ量を算出します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

標準FITSの非圧縮主HDUのヘッダーに限定します。拡張HDUと実画像の完全性は別工程で確認します。 [公式仕様](https://fits.gsfc.nasa.gov/standard30/fits_standard30.pdf)

スニペットは `fitsPrimaryHeader` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
