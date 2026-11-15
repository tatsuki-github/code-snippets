# gcp-github-oidc.tf の使い方

1. `modules/gcp-github-oidc/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "google" {
  project = "my-project"
  region  = "asia-northeast1"
}

module "github_deploy" {
  source            = "./modules/gcp-github-oidc"
  project_id        = "my-project"
  github_repository = "my-org/myapp"
  project_roles     = ["roles/run.developer", "roles/artifactregistry.writer", "roles/iam.serviceAccountUser"]
}
```

3. 認証して適用する。

```bash
gcloud auth application-default login
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- ワークフロー側: permissions に id-token: write、google-github-actions/auth に workload_identity_provider と service_account を渡す。
- attribute_condition でリポジトリ（とブランチ）を必ず絞る。roles/owner や editor は付けない。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
