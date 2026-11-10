# microvm-snapshot-restore-approval

利用者、固定イメージ、ポリシー版、期限が一致する場合に限りスナップショットを再利用します。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

利用者の秘密や一時トークンを保存していないスナップショットを対象にします。判定に使うメタデータは保存側で管理します。 [公式仕様](https://vercel.com/kb/guide/vercel-sandbox-duration-and-persistence)

スニペットは `microvmSnapshotRestoreApproval` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
