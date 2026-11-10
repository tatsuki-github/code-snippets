# chat-mask-reference-boundary

個人情報をリクエスト専用のプレースホルダーに置き換え、回答中の未発行参照を拒否します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Enterprise-Platform-Programme-Platform-Engineering-LLM-Implementation-and-MLOps_~022107122176048446459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

名前空間はサーバーでランダムに生成します。このフローは原文を復元せず、自由記述の機密情報は別ルールで管理します。 [公式仕様](https://genai.owasp.org/llmrisk/llm022025-sensitive-information-disclosure/)

スニペットは `chatMaskReferences` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
