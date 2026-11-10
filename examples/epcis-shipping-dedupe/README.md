# epcis-shipping-dedupe

EPCISの出荷ObjectEventを選び、同じeventIDの再送と内容の衝突を区別します。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/EDI-Consultants-with-expertise-scoping-out-for-integration-platforms_~022116091851619741670/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

eventID付きのOBSERVE出荷イベントを対象にします。JSON-LD展開、CBVの全語彙、永続的な重複排除は利用先で扱います。 [公式仕様](https://ref.gs1.org/standards/epcis/2.0.0)

スニペットは `epcisShippingEvents` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
