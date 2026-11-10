# hl7-v2-ack-routing

受信済みのHL7 v2メッセージからMSHを読み、送受信先を反転したアプリケーションACKを組み立てます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Healthcare-Integration-Developer-HL7-FHIR-EHR-Legacy-Systems_~022118621749943954565/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

HL7 v2.5.1のoriginal acknowledgment modeを対象にします。受け付け結果の判断とMLLPフレーミングは呼び出し側で行います。 [公式仕様](https://hl7.eu/HL7v2x/v251/std251/ch02.html)

スニペットは `hl7v2OriginalAck` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
