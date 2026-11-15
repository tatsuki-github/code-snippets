# cloudflare-waf.tf の使い方

1. `modules/cloudflare-waf/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "cloudflare" {}
# 認証: export CLOUDFLARE_API_TOKEN=...（必要な権限だけを付けたトークン）

module "waf" {
  source            = "./modules/cloudflare-waf"
  zone_id           = module.zone.zone_id
  admin_allowed_ips = ["203.0.113.0/24"]
  rate_limit_paths  = ["/api/", "/login"]
}
```

3. 適用する。

```bash
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- 無料プランはレート制限の period が 10 秒のみ・ルール数にも上限がある。プランに合わせて変数を調整する。
- 管理画面の制限を入れる前に、自分の IP が admin_allowed_ips に入っていることを確認する。
- トークンの権限: Zone WAF:Edit。
- API トークンは必要な権限だけに絞り、リポジトリや state 以外に残さない。state はリモートバックエンドに暗号化して置く。
