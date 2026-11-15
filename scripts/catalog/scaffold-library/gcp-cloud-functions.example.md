# gcp-cloud-functions.tf の使い方

1. `modules/gcp-cloud-functions/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "google" {
  project = "my-project"
  region  = "asia-northeast1"
}

module "fn" {
  source          = "./modules/gcp-cloud-functions"
  project_id      = "my-project"
  name            = "myapp-hook"
  source_zip_path = "${path.root}/dist/function.zip"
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
- 既定は認証必須（ID トークンで呼ぶ）。Webhook の受け口などで公開するなら public = true と、署名の検証を関数内で。
- Pub/Sub やストレージのイベントで起動するなら event_trigger を追加する。
- state はリモート（S3 / Azure Storage / GCS のバックエンド）に置き、ロックを有効にする。state には秘密情報が含まれうるため、暗号化とアクセス制限をする。
- `terraform plan` の削除・置き換えは必ず確認する（本番の DB・ストレージ）。
