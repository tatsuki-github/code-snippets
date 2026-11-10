# support-human-handoff

問い合わせを自動回答・要確認・有人引き継ぎに振り分け、利用者の有人希望を優先します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Agent-Chatbot-Developer-Powered-Application-with-WhatsApp-CRM-Integration_~022117317517887301733/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

リスク分類はサーバーのルールで渡します。モデルの確信度は補助入力として扱い、有人希望や必須対応を上書きしません。 [公式仕様](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/)

スニペットは `supportHandoffDecision` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
