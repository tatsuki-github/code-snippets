# azure-functions.tf の使い方

1. `modules/azure-functions/main.tf` として配置する（モジュールとして呼び出す）。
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

module "fn" {
  source              = "./modules/azure-functions"
  name                = "myapp-jobs"
  resource_group_name = azurerm_resource_group.this.name
  location            = azurerm_resource_group.this.location
}

# func azure functionapp publish <function_app_name>
```

3. 認証して適用する。

```bash
az login && az account set --subscription <サブスクリプション ID>
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- Flex Consumption プラン（従量課金・VNet 統合可）。旧来の Linux Consumption（Y1）は新規作成が終了予定。
- ストレージは共有キー無効。ローカル開発では Azurite か自分の Entra ID に Storage Blob Data Owner を付ける。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
