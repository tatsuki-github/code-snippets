# chat-generation-tab-race

再生成の後で届いた古い応答やキャンセル済みイベントをUIの状態に反映しないようにします。 [関連分野の公開募集](https://www.freelancer.com/projects/generative-ai/RAG-Powered-Chatbot-Development)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

生成IDはサーバーで一意に割り当てます。未着イベントがある場合は再開・再読み込みを行います。 [公式仕様](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-resume-streams)

スニペットは `chatGenerationReducer` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
