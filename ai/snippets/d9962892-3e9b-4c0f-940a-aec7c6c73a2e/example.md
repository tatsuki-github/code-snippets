# aws-rds-postgres.tf の使い方

1. `modules/aws-rds-postgres/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "aws" {
  region = "ap-northeast-1"
  default_tags { tags = { Project = "myapp", Env = "prod" } }
}

module "db" {
  source                     = "./modules/aws-rds-postgres"
  name                       = "myapp-prod"
  vpc_id                     = module.network.vpc_id
  private_subnet_ids         = module.network.private_subnet_ids
  allowed_security_group_ids = [module.app.task_security_group_id]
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
- パスワードは Secrets Manager に自動で作られ、ローテーションされる。アプリは master_user_secret_arn から読む（または IAM 認証）。
- 本番以外は multi_az = false・instance_class を小さくして節約。
- 削除保護・最終スナップショットが有効。消すときは deletion_protection を false にして apply してから。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
