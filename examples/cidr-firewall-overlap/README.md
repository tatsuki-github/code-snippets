# cidr-firewall-overlap

アクセス許可リストのIPv4とIPv6のCIDRを正規化して、重なる範囲を確認します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Ipv4-and-ipv6-Consulting_~022102890988651945261/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

IPv4とIPv6を別ファミリーとして扱います。IPv4マップドIPv6をIPv4へ変換する環境では先に変換してください。 [公式仕様](https://www.rfc-editor.org/rfc/rfc4291.html#section-2.3)

スニペットは `cidrOverlap` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
