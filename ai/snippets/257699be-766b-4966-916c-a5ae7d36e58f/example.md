# azure-container-apps.tf の使い方

1. `modules/azure-container-apps/main.tf` として配置する（モジュールとして呼び出す）。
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

module "app" {
  source                   = "./modules/azure-container-apps"
  name                     = "myapp-api"
  resource_group_name      = azurerm_resource_group.this.name
  location                 = azurerm_resource_group.this.location
  infrastructure_subnet_id = module.network.subnet_ids["app"]
  image_tag                = var.image_tag
}

# az acr build -r <acr_login_server の名前> -t myapp-api:<tag> .
```

3. 認証して適用する。

```bash
az login && az account set --subscription <サブスクリプション ID>
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- 初回はイメージがまだないため、先に ACR だけ apply（-target）してイメージを push するか、公開イメージで起動してから切り替える。
- 秘密情報は Key Vault に置き、マネージド ID で読む（Container Apps のシークレット参照でも可）。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
