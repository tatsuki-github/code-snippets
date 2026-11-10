# edifact-desadv-preflight

EDIFACTの区切りとリリース文字を解釈し、出荷通知のメッセージ参照と件数を照合します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/EDI-Consultants-with-expertise-scoping-out-for-integration-platforms_~022116091851619741670/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

任意のUNAと単一のUNH〜UNTを対象にします。外側のUNBと取引先ごとのメッセージ実装ガイドは別工程で扱います。 [公式仕様](https://unece.org/fileadmin/DAM/trade/edifact/untdid/d422_s.htm)

スニペットは `edifactDesadv` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
