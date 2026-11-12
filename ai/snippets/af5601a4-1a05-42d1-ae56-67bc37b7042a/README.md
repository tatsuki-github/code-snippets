# Databricks 移行計画書テンプレート（棚卸し・波の計画・新旧の突き合わせ・並行稼働・切り替えと切り戻し）

ID: af5601a4-1a05-42d1-ae56-67bc37b7042a
Revision: 1
Fingerprint: c74bcc0d6d3d5262b3620e9892bf5f168088ecd215b4cbc2ae2e2f3b873a7e9a

## 用途
既存の DWH・Hadoop・バッチから Databricks へ移行する計画書のひな形。棚卸し、方式（型と値の対応・データの運び方）、波に分けた計画、過去分の取り込み、新旧の突き合わせの基準、切り替えと切り戻し、体制・費用・リスクをまとめる。
- Databricks 移行計画書テンプレート（棚卸し・波の計画・新旧の突き合わせ・並行稼働・切り替えと切り戻し）が必要な案件の立ち上げで。
- 既存の DWH・Hadoop・バッチから Databricks へ移行する計画書のひな形。棚卸し、方式（型と値の対応・データの運び方）、波に分けた計画、過去分の取り込み、新旧の突き合わせの基準、切り替えと切り戻し、体制・費用・リスクをまとめる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- 対象ツールのバージョンを確認する。

## 配置する実装
- databricks-migration-plan-template.md

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル databricks-migration-plan-template.md を配置する。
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
- 〔 〕を置き換える。合格の基準と期間は例なので、移行元の製品・データ量・締め処理に合わせて決め直す。契約の終了日と並行稼働の費用は、依頼主と確認する。
- 節の構成・表の列数・置き換え箇所の形式を静的テストで確認済み。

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
    "path": "scripts/catalog/scaffold-library/databricks-migration-plan-template.md",
    "commit": null,
    "sha256": "7eb831556999e2555cc9ce3bbd499587808532a1b4c53e0caa6e24353e79924d",
    "modified": false
  },
  "provenance": [
    {
      "file": "databricks-migration-plan-template.md",
      "path": "scripts/catalog/scaffold-library/databricks-migration-plan-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
