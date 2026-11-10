# buildkit-secret-env-plan

CIの資格情報をBuildKitのシークレット参照に変換し、秘密値を起動引数に含めません。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

Dockerfileとビルダーを信頼できる場合に限定します。シークレットのマウント先で実行される処理は値を読めます。 [公式仕様](https://docs.docker.com/build/building/secrets/)

スニペットは `buildkitSecretEnvPlan` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
