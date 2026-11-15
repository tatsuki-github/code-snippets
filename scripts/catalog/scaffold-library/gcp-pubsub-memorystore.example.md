# gcp-pubsub-memorystore.tf の使い方

1. `modules/gcp-pubsub-memorystore/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "google" {
  project = "my-project"
  region  = "asia-northeast1"
}

module "mq" {
  source     = "./modules/gcp-pubsub-memorystore"
  project_id = "my-project"
  name       = "myapp-events"
  network_id = module.network.network_id
  depends_on = [module.db] # プライベートサービスアクセスを共用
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
- Memorystore は TLS 必須。クライアントは server_ca_certs を信頼して接続し、AUTH 文字列を使う。
- push 配信にするなら push_endpoint と、検証用のサービスアカウントを指定する（受け側で OIDC トークンを検証）。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
