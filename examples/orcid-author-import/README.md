# orcid-author-import

研究者のORCID iDを検査して、論文メタデータへ保存する同一形式のURLに変換します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

識別子の構文とチェックサムを検査します。本人の認証やレコードの存在確認はORCID側の連携で行います。 [公式仕様](https://support.orcid.org/hc/en-us/articles/360006897674-Structure-of-the-ORCID-Identifier)

スニペットは `orcidIdentifier` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
