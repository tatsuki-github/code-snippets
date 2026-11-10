# modbus-holding-register-read

取得済みのModbus RTU応答のCRC・機器アドレス・件数を照合してレジスタを読みます。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Industrial-IoT-Gateway-Engineer_~022112554580286206775/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

FC03とその例外応答に限定します。受信タイミング、電気的な接続、レジスタの物理単位は機器側の仕様を確認します。 [公式仕様](https://modbus.org/docs/Modbus_over_serial_line_V1_02.pdf)

スニペットは `modbusRtuHolding` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
