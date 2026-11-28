# App Service（Linux・Node 22 LTS）を Bicep で作ってデプロイする

`azureAppServiceNode22.bicep` は、App Service プラン（Linux）と Web アプリ（`NODE|22-lts`）、staging スロット、Key Vault 参照のためのロール割り当てを作る。
アプリ側の起動コード（`PORT` で待ち受け・`/healthz`・SIGTERM で正常終了）は `azureAppServiceServer.ts` を参照。

## 前提

- Azure CLI（`az bicep` が使える版）と、デプロイ先のリソース グループ。
- RBAC モードの Key Vault が同じリソース グループにあること（`--enable-rbac-authorization true`）。
- デプロイする人に、リソース グループの「共同作成者」と、Key Vault にロールを付けるための「ユーザー アクセス管理者」（または「ロールベースのアクセス制御の管理者」）。

## 1. テンプレートを確かめる

API バージョンとプロパティ名は Microsoft Learn の ARM テンプレート リファレンス（Microsoft.Web/sites・serverfarms・sites/slots・sites/basicPublishingCredentialsPolicies）に合わせてあるが、適用前に必ずビルドと検証をする。

```bash
az bicep build --file azureAppServiceNode22.bicep          # 構文・型・API バージョンの警告
az deployment group what-if -g rg-myapp -f azureAppServiceNode22.bicep \
  -p name=myapp keyVaultName=kv-myapp                       # 何が作られ・変わるか
```

## 2. デプロイする

```bash
az deployment group create -g rg-myapp -f azureAppServiceNode22.bicep \
  -p name=myapp keyVaultName=kv-myapp \
     keyVaultSecretSettings='{"DB_PASSWORD":"db-password","STRIPE_API_KEY":"stripe-api-key"}' \
     appSettings='{"COSMOS_ENDPOINT":"https://cosmos-myapp.documents.azure.com:443/"}'
```

- `keyVaultSecretSettings` の値は Key Vault の **シークレット名**（値そのものではない）。アプリ設定には `@Microsoft.KeyVault(VaultName=kv-myapp;SecretName=db-password)` が入り、App Service が MI で読み出して環境変数 `DB_PASSWORD` として渡す。
- ロールの反映には数分かかる。直後の起動で参照が解決できないときは、ポータルの「環境変数」で参照の状態（緑のチェック）を確かめ、`az webapp restart` する。
- Cosmos DB・Storage・Service Bus を使うなら、出力の `principalId`（と `stagingPrincipalId`）にデータ プレーンのロールを付ける。

## 3. アプリをデプロイする（ビルド済みの Zip）

`SCM_DO_BUILD_DURING_DEPLOYMENT=false` と `WEBSITE_RUN_FROM_PACKAGE=1` にしているので、**`node_modules` を含めてビルドした Zip** を送る。wwwroot は読み取り専用になる（実行時にファイルを書くなら `/tmp` か Blob へ）。Linux で Run From Package を使う場合の対応状況・制限は Learn の「Run your app from a ZIP package」で確認する。

```bash
npm ci && npm run build && npm prune --omit=dev
zip -r app.zip dist node_modules package.json

# まず staging スロットへ
az webapp deploy -g rg-myapp -n app-myapp --slot staging --src-path app.zip --type zip
curl -fsS https://app-myapp-staging.azurewebsites.net/healthz

# 問題なければ本番とスワップ（戻すときは同じコマンドをもう一度）
az webapp deployment slot swap -g rg-myapp -n app-myapp --slot staging --target-slot production
```

FTP / SCM の基本認証は無効にしてあるので、デプロイは `az login`（Entra ID）か GitHub Actions の OIDC（`azure/login` + `azure/webapps-deploy`）で行う。発行プロファイルは使えない。

## 4. 確認とログ

```bash
az webapp config show -g rg-myapp -n app-myapp --query "{fx:linuxFxVersion, tls:minTlsVersion, ftps:ftpsState, health:healthCheckPath, cmd:appCommandLine}"
az webapp log config -g rg-myapp -n app-myapp --docker-container-logging filesystem
az webapp log tail -g rg-myapp -n app-myapp
```

## 注意

- スロットと Always On には Standard（S1）以上のプランが要る。正常性チェックで不健全なインスタンスを入れ替えるには 2 インスタンス以上にする。
- フロントエンドは 1 要求を 230 秒で打ち切る。長い処理はキュー（Service Bus）と状態確認 API に分ける。
- Node 22 の LTS 期間が終わる前に `NODE|24-lts` などへ上げる（`az webapp list-runtimes --os linux` で使える版を確認）。
