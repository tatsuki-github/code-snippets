# agent-browser-action-viewport-guard

画面認識時のタブ・文書・表示領域が一致する場合だけ、領域内の座標を実行計画に含めます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Automation-Expert-Needed-Build-Business-Workflows_~022119105962722180461/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

viewRevisionにはスクロール、ズーム、再描画で変わる識別子を実行環境側から設定します。比較とクリックの間隔を最小限にしてください。 [公式仕様](https://www.w3.org/TR/webdriver2/)

スニペットは `agentBrowserViewportGuard` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
