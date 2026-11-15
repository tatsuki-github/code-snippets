# vercel-edge-config.tf の使い方

1. `modules/vercel-edge-config/main.tf` として配置する（モジュールとして呼び出す）。
2. ルートで provider を設定して、モジュールを呼び出す。

```hcl
provider "vercel" {
  team = "my-team" # 個人アカウントなら省略
}
# 認証: export VERCEL_API_TOKEN=...

module "flags" {
  source     = "./modules/vercel-edge-config"
  name       = "myapp-flags"
  project_id = module.web.project_id
  items      = { maintenance = false, newCheckout = { enabled = true, percent = 10 } }
}

// アプリ側（Next.js など）
// import { get } from '@vercel/edge-config';
// if (await get('maintenance')) return new Response('メンテナンス中', { status: 503 });
```

3. 適用する。

```bash
terraform init
terraform plan -out tfplan
terraform apply tfplan
```

## 注意
- 値を Terraform で管理すると、画面での変更は次の apply で戻る。運用で切り替える値は Terraform の管理から外す（lifecycle の ignore_changes など）。
- Edge Config は読み取りが速い代わりに、書き込みの頻度・容量に上限がある。
- API トークンは必要な権限だけに絞り、リポジトリや state 以外に残さない。state はリモートバックエンドに暗号化して置く。
