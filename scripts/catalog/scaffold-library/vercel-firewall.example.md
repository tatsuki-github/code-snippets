# vercel-firewall.tf の使い方

1. `modules/vercel-firewall/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "vercel" {
  team = "my-team" # 個人アカウントなら省略
}
# 認証: export VERCEL_API_TOKEN=...

module "firewall" {
  source      = "./modules/vercel-firewall"
  project_id  = module.web.project_id
  blocked_ips = ["198.51.100.0/24"]
}
```

3. 適用する。

```bash
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- レート制限・OWASP などの使える機能と上限はプランで異なる。
- 新しいルールはまず log で動きを確かめてから deny にする（正規の利用者を止めないため）。
- vercel_firewall_config はプロジェクトのファイアウォール設定を丸ごと管理する。画面で足したルールは次の apply で消える。
- API トークンは必要な権限だけに絞り、リポジトリや state 以外に残さない。state はリモートバックエンドに暗号化して置く。
