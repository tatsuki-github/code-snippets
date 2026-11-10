# ai-sdk-support-chat

問い合わせを許可済みのFAQで回答し、根拠がない場合は有人対応へ引き継ぎます。 [関連分野の公開募集](https://www.freelancer.com/projects/generative-ai/RAG-Powered-Chatbot-Development)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

AI SDK 7.0.162の streamText と Output.object を使って、模擬モデルの応答を組み立てます。回答を確定する前に引用IDを照合し、許可済みFAQにない引用は有人引き継ぎに回します。samples/ungrounded.json で引き継ぎを試せます。

呼び出し側で認証し、検索に渡すテナントIDはセッションから取得します。引用IDの一致は回答の意味的な正しさとは別に評価します。 [公式仕様](https://ai-sdk.dev/docs/ai-sdk-core/testing)

スニペットは `groundedSupportChat` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
