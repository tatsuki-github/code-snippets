# azure-github-oidc.tf の使い方

1. `modules/azure-github-oidc/main.tf` として配置する（モジュールとして呼び出す）。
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

module "github_deploy" {
  source              = "./modules/azure-github-oidc"
  name                = "myapp"
  resource_group_name = azurerm_resource_group.this.name
  location            = azurerm_resource_group.this.location
  github_repository   = "my-org/myapp"
  subjects            = { prod = "environment:production" }
  role_assignments    = { rg = { scope = azurerm_resource_group.this.id, role = "Contributor" } }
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
- ワークフロー側: permissions に id-token: write、azure/login に client-id・tenant-id・subscription-id を渡す（シークレット不要）。
- サブスクリプション全体の Owner は付けない。リソースグループ単位で必要なロールだけ。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
