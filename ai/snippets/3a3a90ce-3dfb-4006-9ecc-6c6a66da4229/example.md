# cloudflare-workers-resources.tf の使い方

1. `modules/cloudflare-workers-resources/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "cloudflare" {}
# 認証: export CLOUDFLARE_API_TOKEN=...（必要な権限だけを付けたトークン）

module "workers" {
  source       = "./modules/cloudflare-workers-resources"
  account_id   = var.cloudflare_account_id
  name         = "myapp"
  d1_databases = ["main"]
}

# wrangler.jsonc に出力の ID を書く:
#   "kv_namespaces": [{ "binding": "CACHE", "id": "<kv_namespace_ids.cache>" }]
#   "d1_databases":  [{ "binding": "DB", "database_name": "myapp-main", "database_id": "<d1_database_ids.main>" }]
#   "r2_buckets":    [{ "binding": "UPLOADS", "bucket_name": "myapp-uploads" }]
#   "queues": { "producers": [{ "binding": "JOBS", "queue": "myapp-jobs" }],
#               "consumers": [{ "queue": "myapp-jobs", "dead_letter_queue": "myapp-jobs-dlq", "max_retries": 3 }] }
```

3. 適用する。

```bash
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- Worker 本体は wrangler deploy でデプロイする（コードとリソースの管理を分ける）。
- R2 / D1 は消すとデータも消える。plan の destroy を必ず確認する。
- トークンの権限: Workers KV Storage・Workers R2 Storage・D1・Queues・Workers Scripts の Edit。
- API トークンは必要な権限だけに絞り、リポジトリや state 以外に残さない。state はリモートバックエンドに暗号化して置く。
