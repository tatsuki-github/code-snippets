# registry-tag-pagination-origin

タグ一覧の次ページURLを同じHTTPSオリジンとリポジトリに制限し、カーソル循環を検知します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

LinkヘッダーはHTTPクライアントで解析したrel=nextの参照を渡します。リダイレクトは自動追従しない設定にします。 [公式仕様](https://distribution.github.io/distribution/spec/api/)

スニペットは `registryTagPaginationOrigin` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
