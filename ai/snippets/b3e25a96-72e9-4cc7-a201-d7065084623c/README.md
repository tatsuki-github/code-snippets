# GCP メッセージングとキャッシュ（Pub/Sub・デッドレター・再試行・Memorystore for Redis）

ID: b3e25a96-72e9-4cc7-a201-d7065084623c
Revision: 1
Fingerprint: 2a5a5857b9065d0739cca8404ebbbf51754433df31fe473cb117b14f7bec3727

## 用途
Pub/Sub（トピック・サブスクリプション・デッドレターと必要な権限・指数バックオフの再試行・push も可）と、Memorystore for Redis（プライベートサービスアクセス・TLS・AUTH・HA）を作る Terraform モジュール。
- GCP メッセージングとキャッシュ（Pub/Sub・デッドレター・再試行・Memorystore for Redis）が必要な案件の立ち上げで。
- Pub/Sub（トピック・サブスクリプション・デッドレターと必要な権限・指数バックオフの再試行・push も可）と、Memorystore for Redis（プライベートサービスアクセス・TLS・AUTH・HA）を作る Terraform モジュール。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: modules/gcp-pubsub-memorystore/main.tf
- 対象ツールのバージョンを確認する。

## 配置する実装
- gcp-pubsub-memorystore.tf

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル gcp-pubsub-memorystore.tf を配置する（modules/gcp-pubsub-memorystore/main.tf）。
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
- 構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（google 7.0.0 と 7.46.2）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。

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
    "path": "scripts/catalog/scaffold-library/gcp-pubsub-memorystore.tf",
    "commit": null,
    "sha256": "1ad6a1907ae1a279142d30de07f84519d3d3e9d3410882af3c7605d8dd2e6e31",
    "modified": false
  },
  "provenance": [
    {
      "file": "gcp-pubsub-memorystore.tf",
      "path": "scripts/catalog/scaffold-library/gcp-pubsub-memorystore.tf",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
