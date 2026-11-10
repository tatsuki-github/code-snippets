# sandbox-artifact-range-continuity

部分取得の開始オフセットと強いETagを照合し、途中で置き換わったファイルへの追記を拒否します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

リダイレクト先は取得側で検証し、取得完了後は全体のダイジェストも確認します。 [公式仕様](https://www.rfc-editor.org/rfc/rfc9110.html#name-content-range)

スニペットは `sandboxArtifactRangeContinuity` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
