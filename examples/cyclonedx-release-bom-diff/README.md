# cyclonedx-release-bom-diff

リリース間のSBOMから、追加・削除されたパッケージと同じ版のハッシュ変化を抽出します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Senior-Product-Security-Engineer_~022104704835172184954/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

版付きpurlを持つコンポーネントとSHA-256を対象にします。脆弱性やライセンスの判定は別工程です。 [公式仕様](https://cyclonedx.org/docs/1.6/json/)

スニペットは `cycloneDxPurlDiff` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
