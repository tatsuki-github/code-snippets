# cloudflare-pages.tf の使い方

1. `modules/cloudflare-pages/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "cloudflare" {}
# 認証: export CLOUDFLARE_API_TOKEN=...（必要な権限だけを付けたトークン）

module "pages" {
  source        = "./modules/cloudflare-pages"
  account_id    = var.cloudflare_account_id
  name          = "myapp-web"
  github        = { owner = "my-org", repo = "myapp-web" }
  env_vars      = { PUBLIC_API_URL = "https://api.example.com" }
  secrets       = { API_SECRET = var.api_secret }
  custom_domain = { hostname = "www.example.com", zone_id = module.zone.zone_id }
}
```

3. 適用する。

```bash
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- Git 連携は、先に Cloudflare の GitHub アプリをリポジトリへ入れる。使わない場合は wrangler pages deploy ./dist --project-name myapp-web。
- secrets は Terraform の state に平文で残る。state はアクセスを絞った暗号化ストレージに置く。
- API トークンは必要な権限だけに絞り、リポジトリや state 以外に残さない。state はリモートバックエンドに暗号化して置く。
