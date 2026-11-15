# vercel-project.tf の使い方

1. `modules/vercel-project/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "vercel" {
  team = "my-team" # 個人アカウントなら省略
}
# 認証: export VERCEL_API_TOKEN=...

module "web" {
  source            = "./modules/vercel-project"
  name              = "myapp-web"
  github_repository = "my-org/myapp-web"
  env               = { NEXT_PUBLIC_API_URL = "https://api.example.com" }
  secrets           = { DATABASE_URL = var.database_url }
  domain            = "example.com"
}
```

3. 適用する。

```bash
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- Git 連携は、先に Vercel の GitHub アプリをリポジトリへ入れる。
- 独自ドメインの DNS は Vercel の指示（A レコード 76.76.21.21 など。最新は画面で確認）に従って設定する。Cloudflare で管理する場合は cloudflare-zone の records に追加し、proxied = false にする。
- secrets は Terraform の state に残る。state は暗号化してアクセスを絞る。
- API トークンは必要な権限だけに絞り、リポジトリや state 以外に残さない。state はリモートバックエンドに暗号化して置く。
