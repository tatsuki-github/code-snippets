# gcp-cloud-sql.tf の使い方

1. `modules/gcp-cloud-sql/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "google" {
  project = "my-project"
  region  = "asia-northeast1"
}

module "db" {
  source     = "./modules/gcp-cloud-sql"
  project_id = "my-project"
  name       = "myapp-prod"
  network_id = module.network.network_id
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
- プライベート IP のみ。Cloud Run からは Direct VPC egress、手元からは Cloud SQL Auth Proxy で接続する。
- IAM データベース認証が有効。アプリのサービスアカウントで接続するとパスワードが要らない。
- 削除保護が二重（Terraform と API）。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
