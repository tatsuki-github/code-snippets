# slsa-artifact-subject-check

署名検証後のprovenanceに記録されたビルダーと成果物SHA256を、配布ファイルに照合します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Senior-Product-Security-Engineer_~022104704835172184954/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

検証済みのin-toto Statementだけを入力します。署名・証明書・透明性ログの検証やSLSAレベルの認定は別工程です。 [公式仕様](https://slsa.dev/spec/v1.2/provenance)

スニペットは `slsaSubjectMatch` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
