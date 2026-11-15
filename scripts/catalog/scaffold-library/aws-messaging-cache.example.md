# aws-messaging-cache.tf の使い方

1. `modules/aws-messaging-cache/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "aws" {
  region = "ap-northeast-1"
  default_tags { tags = { Project = "myapp", Env = "prod" } }
}

module "mq" {
  source                     = "./modules/aws-messaging-cache"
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
- キャッシュは TLS 必須。クライアントは rediss:// で、AUTH トークンは cache_auth_secret_arn から読む。
- SQS をそのまま Lambda に繋ぐ場合、visibility_timeout_seconds は関数のタイムアウトの 6 倍に。
- DLQ のアラームには通知先（SNS → メール/Slack）を alarm_actions で追加する。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
