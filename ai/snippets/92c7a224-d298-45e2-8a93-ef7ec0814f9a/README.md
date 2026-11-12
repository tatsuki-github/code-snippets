# Databricks 本番移行前チェックリスト（再実行・品質・性能と費用・権限・配置・監視）

ID: 92c7a224-d298-45e2-8a93-ef7ec0814f9a
Revision: 1
Fingerprint: 7622c5cd441fbadb7922cd74e5757a65f3e25f130c05c81eacf5983cf8d7bba6

## 用途
Databricks のジョブやパイプラインを本番で動かす前の確認表。再実行と整合性、データ品質、性能と費用、セキュリティと権限、配置と変更、監視と運用、引き継ぎの 7 つの観点で確認する。
- Databricks 本番移行前チェックリスト（再実行・品質・性能と費用・権限・配置・監視）が必要な案件の立ち上げで。
- Databricks のジョブやパイプラインを本番で動かす前の確認表。再実行と整合性、データ品質、性能と費用、セキュリティと権限、配置と変更、監視と運用、引き継ぎの 7 つの観点で確認する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- databricks-production-readiness-checklist.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル databricks-production-readiness-checklist.md を配置する。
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
- 項目は一般的な観点なので、案件の構成（ストリームの有無・個人情報の有無・利用するクラウド）に合わせて足し引きする。読んで判断せず、再実行や復元は実際に試す。
- 節・チェック項目数と形式を静的テストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/databricks-production-readiness-checklist.md",
    "commit": null,
    "sha256": "52c03c62c9876c40921b3da5acd0f13281a6a50e703f0a5316ea6c43b5486506",
    "modified": false
  },
  "provenance": [
    {
      "file": "databricks-production-readiness-checklist.md",
      "path": "scripts/catalog/scaffold-library/databricks-production-readiness-checklist.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
