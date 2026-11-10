# pcd-ascii-cloud-qc

PCDのASCII点群を読み、NaNの点を分けて有効点のXYZ範囲を集計します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Data-and-Lidar-Annotation-Specialist_~022119696217856077572/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

PCD 0.7のASCII、COUNT=1の各フィールドに限定します。binaryとbinary_compressedは別のデコーダーを使います。 [公式仕様](https://pointclouds.org/documentation/tutorials/pcd_file_format.html)

スニペットは `pcdAsciiBounds` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
