# mqtt-sensor-subscriptions

MQTTトピックを購読フィルターと照合し、階層ワイルドカードとシステムトピックを扱います。 [関連分野の公開募集](https://www.upwork.com/freelance-jobs/apply/Industrial-IoT-Gateway-Engineer_~022112554580286206775/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

MQTT 3.1.1の通常購読を対象にします。ブローカーのACLとMQTT 5共有購読は利用先で処理します。 [公式仕様](https://docs.oasis-open.org/mqtt/mqtt/v3.1.1/os/mqtt-v3.1.1-os.html#_Topic_Names_and)

スニペットは `mqttTopicFilter` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
