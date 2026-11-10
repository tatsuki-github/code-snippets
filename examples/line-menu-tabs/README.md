# line-menu-tabs

LINE公式アカウントのリッチメニュー改善の公開募集を題材に、予約タブと案内タブの切替設定を組み立てます。 [募集要項](https://www.lancers.jp/work/detail/5564334)

Node.js 22以上で実行できます。サンプルの署名・API応答はローカルで生成し、外部サービスの認証情報は不要です。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

エイリアスがなければ作成、別メニューを指していれば更新、同じなら書き込みなしと判定します。既存メニューIDを入力とし、画像アップロードと実際のPOSTは利用先で行います。 [公式仕様](https://developers.line.biz/en/docs/messaging-api/switch-rich-menus/)

処理は `lineRichMenuAlias` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
