# chat-safe-link-cards

モデルにはリンクIDだけを選ばせ、表示するURLとラベルはサーバー管理のカタログから取り出します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Enterprise-Platform-Programme-Platform-Engineering-LLM-Implementation-and-MLOps_~022107122176048446459/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

回答本文はテキストとして表示します。リンクカードの接続先は信頼済みのHTTPSに限定します。 [公式仕様](https://genai.owasp.org/llmrisk/llm052025-improper-output-handling/)

スニペットは `chatSafeLinkCards` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
