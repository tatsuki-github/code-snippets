# azure-postgres-flexible.tf の使い方

1. `modules/azure-postgres-flexible/main.tf` として配置する（モジュールとして呼び出す）。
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

module "db" {
  source                = "./modules/azure-postgres-flexible"
  name                  = "myapp-prod"
  resource_group_name   = azurerm_resource_group.this.name
  location              = azurerm_resource_group.this.location
  vnet_id               = module.network.vnet_id
  delegated_subnet_id   = module.network.subnet_ids["data"]
  entra_admin_object_id = "<DB 管理者グループのオブジェクト ID>"
  entra_admin_name      = "db-admins"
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
- アプリはマネージド ID + Entra ID 認証で接続するのが推奨（パスワード不要）。
- prevent_destroy が付いている。消すときは外してから。
- Key Vault は消去保護つき（同名で作り直せるのは 30 日後）。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
