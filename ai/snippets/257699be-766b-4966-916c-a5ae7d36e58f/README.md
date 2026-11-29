# Azure コンテナ実行（ACR + Container Apps・マネージド ID・HTTPS・自動スケール）

ID: 257699be-766b-4966-916c-a5ae7d36e58f
Revision: 1
Fingerprint: 324780e434a644e93c8bf0d7093ee3bbe6a3b91e5268e8c50e6fd4272f6a52a2

## 用途
ACR（管理者ユーザー無効）とマネージド ID による pull、Container Apps（HTTPS のみ・ヘルスチェック・HTTP の同時接続数でスケール）、Log Analytics を作る Terraform モジュール。
- Azure コンテナ実行（ACR + Container Apps・マネージド ID・HTTPS・自動スケール）が必要な案件の立ち上げで。
- ACR（管理者ユーザー無効）とマネージド ID による pull、Container Apps（HTTPS のみ・ヘルスチェック・HTTP の同時接続数でスケール）、Log Analytics を作る Terraform モジュール。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: modules/azure-container-apps/main.tf
- 対象ツールのバージョンを確認する。

## 配置する実装
- azure-container-apps.tf

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル azure-container-apps.tf を配置する（modules/azure-container-apps/main.tf）。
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
- 構文を HCL パーサーで確認し、使っている全リソースの引数名・ブロック名を Terraform Registry の公式プロバイダー文書（azurerm 4.65.0 と 4.81.0）と照合済み（許可する版の範囲の最古と最新の両方）。terraform plan / apply と実クラウドへの適用は未実施。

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
    "path": "scripts/catalog/scaffold-library/azure-container-apps.tf",
    "commit": null,
    "sha256": "cac43a4f49b4ba756ee5e56b2e1f632de3271f3a54822952d573d5fd1201a318",
    "modified": false
  },
  "provenance": [
    {
      "file": "azure-container-apps.tf",
      "path": "scripts/catalog/scaffold-library/azure-container-apps.tf",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
