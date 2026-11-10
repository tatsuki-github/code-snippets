# compose-ephemeral-test-stack

実行と試行からComposeのプロジェクト名を作り、同じ名前を使う起動と後片付けの引数を生成します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

信頼できるテスト用Composeファイルに限定します。コンテナ、ネットワーク、ボリュームの名前はComposeによるプロジェクト単位の採番を使い、ホストポートは公開しない構成を対象にします。 [公式仕様](https://docs.docker.com/compose/how-tos/project-name/)

スニペットは `composeEphemeralTestStack` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
