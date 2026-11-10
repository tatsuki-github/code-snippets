# registry-image-promotion-cas

検証済みのダイジェストを昇格し、現在のタグと期待値の違いや再試行を区別します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

CASの対象は配備台帳です。レジストリが条件付き更新を提供しない場合は、書き込みを単一のコントローラーに集約します。 [公式仕様](https://distribution.github.io/distribution/spec/api/)

スニペットは `registryImagePromotionCas` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
