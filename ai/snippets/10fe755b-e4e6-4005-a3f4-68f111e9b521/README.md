# 運用手順書（Runbook）テンプレート（定常作業・デプロイ・監視・障害対応・復元）

ID: 10fe755b-e4e6-4005-a3f4-68f111e9b521
Revision: 1
Fingerprint: d47c1f5690d01a93fce61a78eb73786624f97f9cd04f1d8e0ad70fd4731ad932

## 用途
システムの概要、連絡先、権限、定常作業、デプロイと切り戻し、監視とアラート、障害対応の最初の 15 分、バックアップと復元、障害の記録をまとめる運用手順書のひな形。
- 運用手順書（Runbook）テンプレート（定常作業・デプロイ・監視・障害対応・復元）が必要な案件の立ち上げで。
- システムの概要、連絡先、権限、定常作業、デプロイと切り戻し、監視とアラート、障害対応の最初の 15 分、バックアップと復元、障害の記録をまとめる運用手順書のひな形。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- operations-runbook-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル operations-runbook-template.md を配置する。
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
- 〔 〕を置き換える。コマンドは実際に実行して確かめたものだけを書く。秘密情報の値は書かず、保管場所だけを書く。
- 節の構成・表の列数・チェック項目の形式・秘密情報が含まれないことを静的テストで確認済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.md の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/operations-runbook-template.md",
    "commit": null,
    "sha256": "b89e590ef4825d3b76db8ac359e4407ea8703ab0db08a43dc0da2d64e2ffddb6",
    "modified": false
  },
  "provenance": [
    {
      "file": "operations-runbook-template.md",
      "path": "scripts/catalog/scaffold-library/operations-runbook-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
