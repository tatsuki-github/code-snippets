# App Service（Linux・Node 22 LTS）を Terraform で作る

`azureAppServiceNode22.tf` は Bicep 版（`azureAppServiceNode22.bicep`）と同じ構成を azurerm 4 系で作るモジュール。
App Service プラン（`azurerm_service_plan`・Linux）、Web アプリ（`azurerm_linux_web_app`・`node_version = "22-lts"`）、staging スロット（`azurerm_linux_web_app_slot`）、Key Vault 参照のためのロール割り当て。
アプリ側の起動コード（`PORT` で待ち受け・`/healthz`・SIGTERM で正常終了）は `azureAppServiceServer.ts` を参照。

## 使い方（モジュールとして呼ぶ）

```hcl
provider "azurerm" {
  features {}
  subscription_id = var.subscription_id
}

data "azurerm_key_vault" "kv" {
  name                = "kv-myapp"
  resource_group_name = "rg-myapp"
}

module "web" {
  source              = "./modules/app-service-node22" # azureAppServiceNode22.tf を置いたフォルダー
  name                = "myapp"
  resource_group_name = "rg-myapp"
  location            = "japaneast"
  key_vault_id        = data.azurerm_key_vault.kv.id
  key_vault_name      = data.azurerm_key_vault.kv.name

  # アプリ設定名 → Key Vault のシークレット名（値はここに書かない）
  key_vault_secret_settings = {
    DB_PASSWORD    = "db-password"
    STRIPE_API_KEY = "stripe-api-key"
  }
  app_settings = {
    COSMOS_ENDPOINT = "https://cosmos-myapp.documents.azure.com:443/"
  }
}

output "app_url" { value = "https://${module.web.default_hostname}" }
```

```bash
terraform init
terraform validate          # 引数名・型の確認（azurerm 4.65 以上）
terraform plan -out tfplan
terraform apply tfplan
```

## 作られる設定

| 項目 | 値 |
|---|---|
| ランタイム | `site_config.application_stack.node_version = "22-lts"`（Linux） |
| ID | システム割り当てマネージド ID（本番とスロットで別々） |
| 通信 | `https_only = true`・`minimum_tls_version = "1.2"`・`ftps_state = "Disabled"` |
| 基本認証 | FTP / Web Deploy（SCM）の基本認証を無効。デプロイは Entra ID（`az login` / GitHub Actions の OIDC） |
| 可用性 | `always_on = true`・`health_check_path = "/healthz"`・`worker_count = 2` |
| 起動 | `app_command_line = "node dist/server.js"` |
| 秘密 | `@Microsoft.KeyVault(VaultName=…;SecretName=…)` の参照。MI に Key Vault Secrets User |

## デプロイとスワップ

```bash
npm ci && npm run build && npm prune --omit=dev
zip -r app.zip dist node_modules package.json
az webapp deploy -g rg-myapp -n app-myapp --slot staging --src-path app.zip --type zip
curl -fsS https://app-myapp-staging.azurewebsites.net/healthz
az webapp deployment slot swap -g rg-myapp -n app-myapp --slot staging --target-slot production
```

## 注意

- スロットと Always On には Standard（S1）以上のプランが要る（既定は `P0v3`）。
- Terraform を実行する ID には、Key Vault にロールを付けるための「ユーザー アクセス管理者」（または「ロールベースのアクセス制御の管理者」）が要る。ロールの反映には数分かかり、その間は Key Vault 参照が解決されない（ポータルの「環境変数」で状態を確認し、必要なら再起動）。
- `WEBSITE_RUN_FROM_PACKAGE = "1"` では wwwroot が読み取り専用になる。実行時にファイルを書くなら `/tmp` か Blob Storage へ。Linux での対応状況・制限は Learn の「Run your app from a ZIP package」で確認する。
- `sticky_setting_names` に入れたアプリ設定はスワップしてもスロットに残る。
- Cosmos DB・Storage・Service Bus を使うなら、出力の `principal_id`・`staging_principal_id` にデータ プレーンのロールを付ける。
