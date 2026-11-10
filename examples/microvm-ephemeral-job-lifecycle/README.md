# microvm-ephemeral-job-lifecycle

一時VMを閉域で作成し、コマンドが失敗した場合も停止して両方のエラーを区別します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

createとrunCommandの実装を実行環境から渡します。曖昧な作成失敗やホスト切断に備え、VM側にも短い有効期限を設定します。 [公式仕様](https://vercel.com/docs/sandbox)

スニペットは `microvmEphemeralJobLifecycle` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
