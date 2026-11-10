# las-point-cloud-header

LASのヘッダーだけで点数、XYZ範囲、点レコードに必要なファイル長を照合します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Data-and-Lidar-Annotation-Specialist_~022119696217856077572/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

未圧縮LAS 1.2の点形式0〜3を対象にします。実測点とヘッダーの範囲一致は全点の走査で確認してください。 [公式仕様](https://www.asprs.org/wp-content/uploads/2010/12/asprs_las_format_v12.pdf)

スニペットは `las12Header` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
