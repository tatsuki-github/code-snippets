# scim-group-sync

Entra IDとSCIMのプロビジョニング連携の依頼を題材に、グループメンバーの同期に使うPATCH本文を生成するダミー案件です。 [募集要項](https://www.freelancer.co.za/projects/cloud-computing/entra-scim-integration-with-azure)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/members.json
```

サンプルは残すメンバーに触れず、不要な1件を削除し、新しい1件を追加します。差分がない場合は `null` を出力します。

入力は現在と希望のSCIMメンバーIDです。CLIはリクエスト本文を生成し、サービスへの送信や同時更新の制御は別工程です。 [仕様](https://www.rfc-editor.org/rfc/rfc7644.html)

変換・検証は `scimGroupPatch` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
