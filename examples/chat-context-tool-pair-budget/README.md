# chat-context-tool-pair-budget

会話の直近履歴を予算内に入れながら、ツール呼び出しと結果の組を途中で切りません。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Enterprise-Platform-Programme-Platform-Engineering-LLM-Implementation-and-MLOps_~022107122176048446459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

モデルごとのトークン計測結果を渡します。systemと最新user・出力予約を優先し、呼び出し側でプロバイダーの追加分も確保します。 [公式仕様](https://platform.claude.com/docs/en/build-with-claude/context-windows)

スニペットは `chatContextGroups` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
