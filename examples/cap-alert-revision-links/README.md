# cap-alert-revision-links

CAP XMLの識別子と参照を取り出し、更新・取消を元の通知と結び付けます。

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

正常な入力の出力と、不正な入力で失敗することをサンプルで確認します。

署名と送信元を検証済みのCAP Alert・Update・Cancelが対象です。TestとActualを混在させず、配信と永続状態の更新は利用先で制御します。 [公式仕様](https://docs.oasis-open.org/emergency/cap/v1.2/CAP-v1.2.html)

スニペットは `capAlertRevision` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
