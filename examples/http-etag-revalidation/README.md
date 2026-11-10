# http-etag-revalidation

GET・HEADの再検証で、ETagのリストを弱い比較で照合して304を判断します。 [公開募集](https://www.freelancer.com/projects/wordpress/improve-wordpress-site-performance-36052131)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

引用符内のカンマを区切りと誤認せず、弱いETagと強いETagで同じ値を照合します。

認可と表現の選択を済ませてから呼び出します。GETとHEAD専用です。304は本文を付けず、200にも付けるETagやCache-Controlなどの必要なヘッダーを返します。 [公式仕様](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.2)

スニペットは `httpEtagCache` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
