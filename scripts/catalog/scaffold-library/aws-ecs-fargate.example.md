# aws-ecs-fargate.tf の使い方

1. `modules/aws-ecs-fargate/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "aws" {
  region = "ap-northeast-1"
  default_tags { tags = { Project = "myapp", Env = "prod" } }
}

module "app" {
  source             = "./modules/aws-ecs-fargate"
  name               = "myapp-api"
  vpc_id             = module.network.vpc_id
  public_subnet_ids  = module.network.public_subnet_ids
  private_subnet_ids = module.network.private_subnet_ids
  certificate_arn    = aws_acm_certificate.api.arn
  image_tag          = var.image_tag # CI で git の SHA を渡す
  environment        = { NODE_ENV = "production" }
  secrets            = { DATABASE_PASSWORD = module.db.master_user_secret_arn }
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
- イメージは ARM64 でビルドする（docker buildx --platform linux/arm64）。x86 なら runtime_platform を X86_64 に。
- タグは不変（IMMUTABLE）なので latest の上書きはできない。git の SHA をタグにする。
- readonlyRootFilesystem が true なので、書き込みは /tmp 以外にしない（必要ならボリュームを追加）。
- ALB は削除保護つき。消すときは enable_deletion_protection を false にして apply してから destroy。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
