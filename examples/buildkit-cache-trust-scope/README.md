# buildkit-cache-trust-scope

CIで検証したリポジトリ・イベント・コミットから、読み書きできるキャッシュ名前空間を分けます。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

入力はCIイベントを検証してから渡します。レジストリ側の書き込み権限も同じ範囲に限定します。 [公式仕様](https://docs.docker.com/build/cache/backends/)

スニペットは `buildkitCacheTrustScope` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
