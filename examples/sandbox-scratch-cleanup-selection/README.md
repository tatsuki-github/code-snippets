# sandbox-scratch-cleanup-selection

実行基盤の管理ラベルとリース期限を照合し、活動中の領域を除いた削除候補を返します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

一覧と削除の間に更新される可能性があるため、削除前にもIDと世代をCASで確認します。 [公式仕様](https://docs.docker.com/engine/manage-resources/labels/)

スニペットは `sandboxScratchCleanupSelection` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
