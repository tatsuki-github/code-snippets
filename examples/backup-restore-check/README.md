# backup-restore-check

月次バックアップの復元検証を自動化する依頼から、チェックサムの照合を切り出したダミー案件です。 [募集要項](https://www.freelancer.com/projects/shell-script/powershell-script-for-monthly-backup)

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/restore.json
```

サンプルでは一致・不足・予定外・不一致を各1件に分けます。復元済みデータはBase64で渡すため、バイナリも同じ方法で照合できます。

別途保管した信頼済みマニフェストと読み取り済みデータを照合します。復元やAPI接続は別工程です。CLIは全一致で `0`、差異ありで `1`、入力エラーで `2` を返します。

変換・検証は `restoreDigest` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
