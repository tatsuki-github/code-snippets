# agent-effect-execution-ledger

同じ操作の再実行を防ぎ、通信途絶で結果が不明な処理を照会待ちにします。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Senior-Engineer-RAG-LLMs-Agents-Python_~022119623686407548037/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

永続層でoperation IDを一意にし、状態更新はCASで行います。結果不明の操作は接続先で照合してから再実行します。 [公式仕様](https://genai.owasp.org/llmrisk/llm062025-excessive-agency/)

スニペットは `agentEffectLedger` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
