# cloudflare-zone.tf の使い方

1. `modules/cloudflare-zone/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "cloudflare" {}
# 認証: export CLOUDFLARE_API_TOKEN=...（必要な権限だけを付けたトークン）

module "zone" {
  source     = "./modules/cloudflare-zone"
  account_id = var.cloudflare_account_id
  zone_name  = "example.com"
  records = {
    apex = { type = "A", name = "example.com", content = "203.0.113.10" }
    www  = { type = "CNAME", name = "www", content = "example.com" }
    spf  = { type = "TXT", name = "example.com", content = "v=spf1 -all", proxied = false }
  }
}
```

3. 適用する。

```bash
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- ssl = strict はオリジンに有効な証明書が要る（Cloudflare の Origin CA 証明書を入れるのが簡単）。証明書がないまま適用すると 526 エラーになる。
- HSTS は一度ブラウザに覚えられると取り消しにくい。最初は hsts_max_age = 300 で試す。
- トークンの権限: Zone:Edit（作成時）・Zone Settings:Edit・DNS:Edit。
- API トークンは必要な権限だけに絞り、リポジトリや state 以外に残さない。state はリモートバックエンドに暗号化して置く。
