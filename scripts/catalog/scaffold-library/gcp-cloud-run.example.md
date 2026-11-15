# gcp-cloud-run.tf の使い方

1. `modules/gcp-cloud-run/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "google" {
  project = "my-project"
  region  = "asia-northeast1"
}

module "app" {
  source     = "./modules/gcp-cloud-run"
  project_id = "my-project"
  name       = "myapp-api"
  image_tag  = var.image_tag
  public     = true
  secrets    = { DB_PASSWORD = module.db.password_secret_id }
}

# gcloud builds submit --tag asia-northeast1-docker.pkg.dev/my-project/myapp-api/myapp-api:<tag>
```

3. 認証して適用する。

```bash
gcloud auth application-default login
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- 初回はイメージがまだないため、先に Artifact Registry だけ apply（-target）して push する。
- Cloud SQL に繋ぐなら Direct VPC egress（vpc_access）を template に追加する。
- 削除保護つき。消すときは deletion_protection を false にして apply してから。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
