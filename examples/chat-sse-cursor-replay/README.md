# chat-sse-cursor-replay

切断したチャットのSSEを確定済みイベント番号から再開し、欠番や途中終了を検出します。 [関連分野の公開募集](https://www.freelancer.com/projects/generative-ai/RAG-Powered-Chatbot-Development)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

同じ生成IDのイベント列だけを渡します。再開カーソルは検証済みイベントの保存と一緒に進めます。 [公式仕様](https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation)

スニペットは `chatSseReplay` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
