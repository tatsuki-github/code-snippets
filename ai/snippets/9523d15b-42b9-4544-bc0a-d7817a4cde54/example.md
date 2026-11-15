# cloudflare-tunnel.tf の使い方

1. `modules/cloudflare-tunnel/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "cloudflare" {}
# 認証: export CLOUDFLARE_API_TOKEN=...（必要な権限だけを付けたトークン）

module "tunnel" {
  source     = "./modules/cloudflare-tunnel"
  account_id = var.cloudflare_account_id
  zone_id    = module.zone.zone_id
  name       = "office-server"
  ingress = {
    app   = { hostname = "app.example.com", service = "http://localhost:3000" }
    admin = { hostname = "admin.example.com", service = "http://localhost:8080" }
  }
}

# サーバーで: sudo cloudflared service install $(terraform output -raw tunnel_token)
```

3. 適用する。

```bash
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- サーバー側の受信ポートは閉じたままでよい（cloudflared が外向きに接続する）。
- 管理画面などは cloudflare-access と組み合わせてログイン必須にする。
- token は秘密情報。漏れたらトンネルを作り直す。
- API トークンは必要な権限だけに絞り、リポジトリや state 以外に残さない。state はリモートバックエンドに暗号化して置く。
