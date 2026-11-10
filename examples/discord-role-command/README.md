# discord-role-command

Discordの権限同期ボットの公開募集から、HTTP Interactionでコマンドを受け付ける部分を切り出しました。 [募集要項](https://www.upwork.com/freelance-jobs/apply/Restructure-existing-Discord-server-build-custom-bot-role-sync-from-Supabase_~022092289010933483194/)

Node.js 22以上で実行できます。サンプルの署名・API応答はローカルで生成し、外部サービスの認証情報は不要です。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

ローカルで一時的なEd25519鍵を作り、PINGと権限状況を照会するコマンドの署名を検証します。ロールの変更やSupabaseへの接続は別工程です。 [公式仕様](https://docs.discord.com/developers/interactions/overview)

処理は `discordInteraction` に分離しています。リポジトリ直下でMCPをビルドした後、このディレクトリで `npm run fetch:snippets` を実行すると再取得できます。
