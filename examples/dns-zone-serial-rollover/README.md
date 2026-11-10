# dns-zone-serial-rollover

ゾーン転送のSOAシリアルを、32ビットの周回を考慮して比較します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

RFC 1982の32ビット比較に限定します。差が2³¹の場合は順序未定義として人手確認に回します。 [公式仕様](https://www.rfc-editor.org/rfc/rfc1982.html)

スニペットは `dnsSerialArithmetic` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
