# chat-handoff-evidence-packet

要約が参照する発言を照合し、担当者に渡す抜粋から連絡先をマスクします。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Agent-Chatbot-Developer-Powered-Application-with-WhatsApp-CRM-Integration_~022117317517887301733/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

認証済みの同一スレッドを入力します。マスクは既存の検出規則が対象で、自由記述の機密情報は運用側でも確認します。 [公式仕様](https://genai.owasp.org/llmrisk/llm022025-sensitive-information-disclosure/)

スニペットは `handoffEvidencePacket` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
