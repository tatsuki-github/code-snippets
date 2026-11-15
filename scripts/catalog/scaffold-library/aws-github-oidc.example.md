# aws-github-oidc.tf の使い方

1. `modules/aws-github-oidc/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "aws" {
  region = "ap-northeast-1"
  default_tags { tags = { Project = "myapp", Env = "prod" } }
}

module "github_deploy" {
  source            = "./modules/aws-github-oidc"
  role_name         = "github-deploy-myapp"
  github_repository = "my-org/myapp"
  allowed_subjects  = ["environment:production"]
  policy_arns       = [aws_iam_policy.deploy.arn]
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
- ワークフロー側: permissions に id-token: write を付け、aws-actions/configure-aws-credentials の role-to-assume に role_arn を指定。
- AdministratorAccess は付けない。デプロイに必要な操作だけのポリシーを作る。
- 同じアカウントで 2 つ目以降のロールを作るときは create_provider = false。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
