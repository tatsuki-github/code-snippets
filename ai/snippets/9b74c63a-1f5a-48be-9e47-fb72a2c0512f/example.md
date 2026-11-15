# aws-network.tf の使い方

1. `modules/aws-network/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "aws" {
  region = "ap-northeast-1"
  default_tags { tags = { Project = "myapp", Env = "prod" } }
}

module "network" {
  source             = "./modules/aws-network"
  name               = "myapp-prod"
  az_count           = 3
  single_nat_gateway = false # 本番は AZ ごとに NAT
}
```

3. 認証して適用する。

```bash
aws sso login --profile myapp   # または GitHub Actions では aws-github-oidc のロールで
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- 開発環境は single_nat_gateway = true で NAT 1 台（月数千円の節約）。
- サブネットの CIDR は /16 を 16 分割（パブリック 0〜、プライベート 8〜）。重なる VPC とピアリングしない。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
