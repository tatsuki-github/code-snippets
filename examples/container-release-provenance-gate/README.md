# container-release-provenance-gate

固定イメージのダイジェストと、CIの由来証跡、脆弱性スキャンの対象と有効期間を照合します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

署名を検証済みの証跡だけを入力します。脆弱性の重要度や例外の承認は組織のルールを適用します。 [公式仕様](https://docs.docker.com/build/metadata/attestations/)

スニペットは `containerReleaseProvenanceGate` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
