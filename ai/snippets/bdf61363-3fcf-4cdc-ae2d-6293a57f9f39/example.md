# azure-storage-frontdoor.tf の使い方

1. `modules/azure-storage-frontdoor/main.tf` として配置する（モジュールとして呼び出す）。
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

module "site" {
  source              = "./modules/azure-storage-frontdoor"
  name                = "myapp-web"
  resource_group_name = azurerm_resource_group.this.name
  location            = azurerm_resource_group.this.location
}

# az storage blob upload-batch --account-name <storage_account_name> -d '$web' -s ./dist --auth-mode login --overwrite
```

3. 認証して適用する。

```bash
az login && az account set --subscription <サブスクリプション ID>
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- 独自ドメインは azurerm_cdn_frontdoor_custom_domain を追加（マネージド証明書）。
- Storage の静的サイトのエンドポイントも直接読めるため、完全に閉じたい場合は Premium + Private Link を使う。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
