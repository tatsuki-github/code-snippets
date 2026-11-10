# microvm-approved-tool-command

登録済みのツールIDだけから実行ファイルと引数を作り、モデルが任意のコマンドやオプションを追加できないようにします。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

登録するツールは固定の実行ファイルと引数からなるラッパーとします。ラッパーが外部入力をさらに解釈する場合は、その入口でも検証します。 [公式仕様](https://vercel.com/docs/sandbox)

スニペットは `microvmApprovedToolCommand` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
