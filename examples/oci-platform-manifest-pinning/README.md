# oci-platform-manifest-pinning

OS・CPU・バリアントが一致する実行用マニフェストを1つ選び、子イメージのダイジェストを返します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

インデックスの署名と配布元は取得側で検証します。バリアントを含めて明示的に一致させます。 [公式仕様](https://github.com/opencontainers/image-spec/blob/main/image-index.md)

スニペットは `ociPlatformManifestPinning` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
