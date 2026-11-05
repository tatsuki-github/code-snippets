# deploy-cloudflare.yml の使い方

1. `.github/workflows/deploy.yml` として配置する。
2. Cloudflare でスコープを絞った API トークン（Pages 編集のみ）を作成し、GitHub の Secrets に `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` を登録する。
3. Variables に `CF_PAGES_PROJECT`（Pages のプロジェクト名）を登録する。
4. Settings → Environments に `production` / `preview` を作り、本番は承認者を設定する。
5. ビルド出力先が `dist` でない場合は `pages deploy` の引数を変更する。
