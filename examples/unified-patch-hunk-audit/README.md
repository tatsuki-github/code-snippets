# unified-patch-hunk-audit

単一ファイルのunified diffを読み、hunkヘッダーと実際の変更行数の整合性を確認します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Senior-Product-Security-Engineer_~022104704835172184954/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

GNU形式のテキストdiffを対象にします。差分適用やGitのrename・binary patchの解析は行いません。 [公式仕様](https://www.gnu.org/software/diffutils/manual/diffutils.html#Detailed-Unified)

スニペットは `unifiedDiffHunks` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
