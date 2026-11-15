# gcp-storage-cdn.tf の使い方

1. `modules/gcp-storage-cdn/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "google" {
  project = "my-project"
  region  = "asia-northeast1"
}

module "site" {
  source     = "./modules/gcp-storage-cdn"
  project_id = "my-project"
  name       = "myapp-web"
  domains    = ["www.example.com"]
}

# gcloud storage rsync ./dist gs://<bucket_name> --recursive --delete-unmatched-destination-objects
```

3. 認証して適用する。

```bash
gcloud auth application-default login
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- DNS の A レコードを ip_address に向けると、マネージド証明書が発行される（数十分〜）。
- バケットは公開読み取り。非公開ファイルは別のバケット（public_access_prevention = "enforced"）に置く。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
