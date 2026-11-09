# openapi-contract-check

外部システムとのAPI連携を担当する公開募集から、契約変更のチェックを切り出したダミー案件です。変更前後のOpenAPI 3.1 JSONを比較し、CIで判定できるJSONと終了コードを返します。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Senior-API-Integration-Lead-Integration-Architect_~022119374150144003880/)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/before.json samples/after.json
```

サンプルはヘッダーとリクエストボディの必須化、成功コード `201` とエクスポート操作の削除を検出し、終了コード `1` を返します。検出項目がなければ `0`、入力エラーは `2` です。

比較対象はパス・HTTPメソッド、実効パラメーター、ボディの必須有無、明示された2xxステータスです。パスレベルのパラメーターは操作レベルで上書きでき、`2XX` は個別の成功コードをカバーします。パス項目・パラメーター・ボディの `$ref` は事前に展開してください。スキーマ、メディアタイプ、認証設定の互換性は別途検査が必要です。 [OpenAPI 3.1.1仕様](https://spec.openapis.org/oas/v3.1.1.html)

比較処理は `openapiCompatibility` に分離しています。ルートでMCPをビルドした後、案件ディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
