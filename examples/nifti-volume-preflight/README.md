# nifti-volume-preflight

NIfTI-1のヘッダーから画像寸法、データ型、ボクセル開始位置を読み取ります。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

展開済みの単一ファイルn+1ヘッダーと主要なスカラー型を扱います。空間変換と画像の医学的解釈は対象外です。 [公式仕様](https://nifti.nimh.nih.gov/nifti-1/documentation/nifti1fields/index_html.html)

スニペットは `nifti1VolumeHeader` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
