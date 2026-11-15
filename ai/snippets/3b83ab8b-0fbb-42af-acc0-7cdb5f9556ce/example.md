# aws-eks.tf の使い方

1. `modules/aws-eks/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "aws" {
  region = "ap-northeast-1"
  default_tags { tags = { Project = "myapp", Env = "prod" } }
}

module "eks" {
  source               = "./modules/aws-eks"
  name                 = "myapp-prod"
  private_subnet_ids   = module.network.private_subnet_ids
  public_access_cidrs  = ["203.0.113.10/32"] # 自社の固定 IP
  admin_principal_arns = ["arn:aws:iam::123456789012:role/AWSReservedSSO_Admin_xxxx"]
}

# aws eks update-kubeconfig --name myapp-prod
```

3. 認証して適用する。

```bash
aws sso login --profile myapp   # または GitHub Actions では aws-github-oidc のロールで
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- Kubernetes のバージョンはサポート期間を確認して上げる（AWS の延長サポートは追加料金）。
- ALB を使うなら AWS Load Balancer Controller を Pod Identity で別途入れる。
- 小さな用途なら ECS Fargate（aws-ecs-fargate）の方が運用が軽い。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
