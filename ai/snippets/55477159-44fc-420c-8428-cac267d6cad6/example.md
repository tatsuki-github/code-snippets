# azure-aks.tf の使い方

1. `modules/azure-aks/main.tf` として配置する（モジュールとして呼び出す）。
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

module "aks" {
  source                          = "./modules/azure-aks"
  name                            = "myapp-prod"
  resource_group_name             = azurerm_resource_group.this.name
  location                        = azurerm_resource_group.this.location
  subnet_id                       = module.network.subnet_ids["aks"]
  api_server_authorized_ip_ranges = ["203.0.113.10/32"]
  admin_group_object_ids          = ["<AKS 管理者グループ>"]
}

# az aks get-credentials -g rg-myapp-prod -n aks-myapp-prod && kubelogin convert-kubeconfig -l azurecli
```

3. 認証して適用する。

```bash
az login && az account set --subscription <サブスクリプション ID>
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- ローカルアカウント無効のため kubectl は Entra ID で認証（kubelogin が必要）。
- ACR から pull するなら kubelet_identity_object_id に AcrPull を付ける。
- 小さな用途なら Container Apps（azure-container-apps）の方が運用が軽い。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
