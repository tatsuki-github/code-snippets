# cloudflare-access.tf の使い方

1. `modules/cloudflare-access/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "cloudflare" {}
# 認証: export CLOUDFLARE_API_TOKEN=...（必要な権限だけを付けたトークン）

module "admin_access" {
  source                = "./modules/cloudflare-access"
  account_id            = var.cloudflare_account_id
  name                  = "admin"
  domain                = "admin.example.com"
  allowed_email_domains = ["example.co.jp"]
}
```

3. 適用する。

```bash
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- ログイン方法は Zero Trust の設定で用意する（既定はメールのワンタイム PIN。Google / Entra ID なども追加できる）。
- 入口で守っても、オリジンへ直接アクセスされると素通りする。Tunnel（cloudflare-tunnel）で公開するか、オリジンで Cf-Access-Jwt-Assertion を検証する。
- Zero Trust は 50 人まで無料。
- API トークンは必要な権限だけに絞り、リポジトリや state 以外に残さない。state はリモートバックエンドに暗号化して置く。
