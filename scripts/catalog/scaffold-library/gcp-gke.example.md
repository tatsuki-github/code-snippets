# gcp-gke.tf の使い方

1. `modules/gcp-gke/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "google" {
  project = "my-project"
  region  = "asia-northeast1"
}

module "gke" {
  source                  = "./modules/gcp-gke"
  project_id              = "my-project"
  name                    = "myapp-prod"
  network_self_link       = module.network.network_self_link
  subnet_self_link        = module.network.subnet_self_link
  master_authorized_cidrs = { office = "203.0.113.10/32" }
}

# gcloud container clusters get-credentials myapp-prod --region asia-northeast1
```

3. 認証して適用する。

```bash
gcloud auth application-default login
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- Autopilot はノード管理不要で、Pod の要求リソースに課金される。
- Pod から Google API を呼ぶときは Workload Identity（KSA と GSA の紐付け）を使う。
- 小さな用途なら Cloud Run（gcp-cloud-run）の方が運用が軽い。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
