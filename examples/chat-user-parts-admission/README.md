# chat-user-parts-admission

クライアントから届くメッセージ部品を検査し、偽のassistant・toolメッセージを会話履歴へ混入させません。 [関連分野の公開募集](https://www.freelancer.com/projects/generative-ai/RAG-Powered-Chatbot-Development)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

UIの新規userメッセージ専用です。信頼済みの履歴・ツール結果・添付はサーバーで別に読み込みます。 [公式仕様](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-message-persistence)

スニペットは `chatUserParts` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
