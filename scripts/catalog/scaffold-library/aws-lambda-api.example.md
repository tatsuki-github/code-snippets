# aws-lambda-api.tf の使い方

1. `modules/aws-lambda-api/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "aws" {
  region = "ap-northeast-1"
  default_tags { tags = { Project = "myapp", Env = "prod" } }
}

module "api" {
  source             = "./modules/aws-lambda-api"
  name               = "myapp-api"
  package_path       = "${path.root}/dist/function.zip"
  cors_allow_origins = ["https://example.com"]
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
- zip は arm64 用に作る（ネイティブモジュールがある場合）。
- API は認証なし。必要ならオーソライザー（JWT）を追加する。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
