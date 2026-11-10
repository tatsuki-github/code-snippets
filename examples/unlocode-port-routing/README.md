# unlocode-port-routing

UN/LOCODEの港機能とステータスを使い、船積み先コードを事前検査します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Remote-Logistics-Coordinator-Ocean-Freight-QuickBooks-Desktop-Enterprise_~022112956412188554960/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

固定版のマスターから選んだ6列を使います。利用を認めるステータスは運用側で明示し、マスターの更新日を管理してください。 [公式仕様](https://unlocode.unece.org/docs/data-attributes/)

スニペットは `unlocodePortRouting` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
