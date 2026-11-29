# AWS メッセージングとキャッシュ（SNS → SQS・デッドレター・ElastiCache Valkey/Redis）

ID: 5eb21097-4366-49c9-a440-c68ab5666bbf
Revision: 1
Fingerprint: b5bdbbacd03a8a5d81ae20a6dfc2fa22194adab477f8df3d12aa50d220dbff81

## 用途
SNS トピックから SQS キューへ配信（デッドレターキュー・暗号化・DLQ のアラーム）し、ElastiCache（Valkey/Redis、TLS・AUTH・暗号化・自動フェイルオーバー）を作る Terraform モジュール。
- AWS メッセージングとキャッシュ（SNS → SQS・デッドレター・ElastiCache Valkey/Redis）が必要な案件の立ち上げで。
- SNS トピックから SQS キューへ配信（デッドレターキュー・暗号化・DLQ のアラーム）し、ElastiCache（Valkey/Redis、TLS・AUTH・暗号化・自動フェイルオーバー）を作る Terraform モジュール。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: modules/aws-messaging-cache/main.tf
- 対象ツールのバージョンを確認する。

## 配置する実装
- aws-messaging-cache.tf

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル aws-messaging-cache.tf を配置する（modules/aws-messaging-cache/main.tf）。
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
- 適用前に terraform plan で作成・変更されるリソースと費用を確認する（NAT・ロードバランサー・DB・Kubernetes は常時課金）。state はリモートバックエンドに暗号化して置く。
- 構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（AWS 6.0.0 と 6.73.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。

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
    "path": "scripts/catalog/scaffold-library/aws-messaging-cache.tf",
    "commit": null,
    "sha256": "14991143656aabc0045c13d31a693798775edfbcc3fabae0ab745840006339c9",
    "modified": false
  },
  "provenance": [
    {
      "file": "aws-messaging-cache.tf",
      "path": "scripts/catalog/scaffold-library/aws-messaging-cache.tf",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
