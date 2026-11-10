# agent-fetch-route-allowlist

モデルが指定したURLを、信頼済みの公開オリジンと許可パスに限定します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Senior-Engineer-RAG-LLMs-Agents-Python_~022119623686407548037/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

ネットワーク層でも名前解決後の接続先を検査し、リダイレクトを禁止します。許可オリジンはモデルに設定させません。 [公式仕様](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)

スニペットは `agentFetchRoute` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
