# azure-messaging-cache.tf の使い方

1. `modules/azure-messaging-cache/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "azurerm" {
  features {}
  subscription_id = "00000000-0000-0000-0000-000000000000" # azurerm 4.x は必須
}

resource "azurerm_resource_group" "this" {
  name     = "rg-myapp-prod"
  location = "japaneast"
}

module "mq" {
  source              = "./modules/azure-messaging-cache"
  name                = "myapp-prod"
  resource_group_name = azurerm_resource_group.this.name
  location            = azurerm_resource_group.this.location
  app_principal_ids   = [module.app.identity_principal_id]
}
```

3. 認証して適用する。

```bash
az login && az account set --subscription <サブスクリプション ID>
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- Service Bus は接続文字列を無効化。アプリは DefaultAzureCredential で接続する。
- Azure Cache for Redis は廃止予定のため後継の Azure Managed Redis を使う。アクセスキーは無効なので Entra ID 認証に対応したクライアントを使う。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
