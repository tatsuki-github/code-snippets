# sarif-ci-baseline-gate

SARIFのルールID・相対パス・指紋で基準との差分を求め、新規警告をCIへ渡します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Senior-Product-Security-Engineer_~022104704835172184954/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

単一ランの明示ruleIdとprimaryLocationLineHashを使います。スキャンツールと指紋の方式は基準と同じものを使ってください。 [公式仕様](https://docs.oasis-open.org/sarif/sarif/v2.1.0/os/sarif-v2.1.0-os.html)

スニペットは `sarifBaselineGate` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
