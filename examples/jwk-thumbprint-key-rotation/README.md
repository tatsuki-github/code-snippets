# jwk-thumbprint-key-rotation

JWKの公開メンバーだけからSHA-256のthumbprintを求め、kidが変わっても同じ鍵を識別します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

RSAと標準NIST ECの公開表現を扱います。鍵の信頼性、強度、曲線上の点かどうかは暗号ライブラリで検証します。 [公式仕様](https://www.rfc-editor.org/rfc/rfc7638.html)

スニペットは `jwkPublicThumbprint` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
