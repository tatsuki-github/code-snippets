# Terraform の state の置き場（S3・ネイティブロック・バージョニング・KMS・TLS 必須）

ID: 312e0b2a-3c01-44ce-8e95-622fe8a397c8
Revision: 1
Fingerprint: 4abd040c58f762fa19a8e1a4fb68b841153d917ca15d07d09be254b0b4b369f4

## 用途
state を置く S3 バケットを、バージョニング・KMS 暗号化・公開の遮断・TLS 以外の拒否・削除防止・古い版の削除つきで作る。ロックは S3 のネイティブロック（use_lockfile）で DynamoDB は不要。
- Terraform の state の置き場（S3・ネイティブロック・バージョニング・KMS・TLS 必須）が必要な案件の立ち上げで。
- state を置く S3 バケットを、バージョニング・KMS 暗号化・公開の遮断・TLS 以外の拒否・削除防止・古い版の削除つきで作る。ロックは S3 のネイティブロック（use_lockfile）で DynamoDB は不要。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- terraform-state-backend.tf

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル terraform-state-backend.tf を配置する。
3. example.md を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.md

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- Terraform 1.10 以上。state には秘密が平文で入ることがあるので、読める人を絞る。
- terraform fmt と構造・安全設定を静的テストで確認済み。terraform validate・実際の作成は未確認。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.md の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/terraform-state-backend.tf",
    "commit": null,
    "sha256": "60c33440e0d5066d96aee808960090deb0a382d27710789cdbfcd9d83eea4f7f",
    "modified": false
  },
  "provenance": [
    {
      "file": "terraform-state-backend.tf",
      "path": "scripts/catalog/scaffold-library/terraform-state-backend.tf",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
