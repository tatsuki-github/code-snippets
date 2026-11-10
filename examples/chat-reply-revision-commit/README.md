# chat-reply-revision-commit

生成中に履歴が更新されても別のターンに回答を書き込まないよう、リビジョンとリクエストIDを照合します。 [関連分野の公開募集](https://www.freelancer.com/projects/generative-ai/RAG-Powered-Chatbot-Development)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

永続層では読み取り・比較・更新をCASまたは同じトランザクションで行います。認証済みの会話を渡します。 [公式仕様](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1)

スニペットは `chatReplyCommit` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
