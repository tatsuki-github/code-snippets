# aws-s3-cloudfront.tf の使い方

1. `modules/aws-s3-cloudfront/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "aws" {
  region = "ap-northeast-1"
  default_tags { tags = { Project = "myapp", Env = "prod" } }
}

module "site" {
  source = "./modules/aws-s3-cloudfront"
  name   = "myapp-web"
}

# デプロイ: aws s3 sync ./dist s3://$(terraform output -raw bucket_name) --delete
#         aws cloudfront create-invalidation --distribution-id <id> --paths "/*"
```

3. 認証して適用する。

```bash
aws sso login --profile myapp   # または GitHub Actions では aws-github-oidc のロールで
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- 独自ドメインの証明書は us-east-1 の ACM で発行する（CloudFront の制約）。
- API とファイルを同じドメインで出すなら origin と ordered_cache_behavior を追加する。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
