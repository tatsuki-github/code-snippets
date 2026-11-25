# terraform-state-backend.tf の使い方

1. 土台を作る（このディレクトリだけはローカルの state。作ったあと state ファイルは安全な場所に保管するか、後で S3 へ移す）

```bash
terraform init
terraform apply -var 'bucket_name=example-tfstate-123456789012' \
  -var 'admin_role_arns=["arn:aws:iam::123456789012:role/github-actions-terraform","arn:aws:iam::123456789012:role/admin"]'
terraform output backend_config
```

2. 各環境（例: `envs/production/backend.tf`）から指す

```hcl
terraform {
  backend "s3" {
    bucket       = "example-tfstate-123456789012"
    key          = "shop/production/terraform.tfstate"
    region       = "ap-northeast-1"
    encrypt      = true
    kms_key_id   = "arn:aws:kms:ap-northeast-1:123456789012:key/..."
    use_lockfile = true
  }
}
```

```bash
terraform init -migrate-state   # ローカルの state を S3 へ移す
```

注意:

- 環境ごとに `key` を分ける（同じ key を 2 つの環境で使うと互いに上書きする）
- state には DB のパスワードなど秘密が平文で入ることがある。読み取れる人を `admin_role_arns` に絞る
- 壊したときは S3 の以前の版を `aws s3api get-object --version-id ...` で取り出して戻す
- DynamoDB のロック表を使っている既存の環境は、`use_lockfile = true` を足して両方でロックしてから、表を外す
