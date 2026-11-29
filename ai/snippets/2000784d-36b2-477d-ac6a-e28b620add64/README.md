# 公開済みレコードを更新・削除できなくする DB トリガー（PostgreSQL）

ID: 2000784d-36b2-477d-ac6a-e28b620add64
Revision: 2
Fingerprint: 48778e3a34732f0b215066579eb9370640996e2d06915fc5fd0e2464772991df

## 用途
公開済みバージョンのレコードを更新・削除できなくするトリガー関数。
- 公開済みデータの不変性を DB 側で保証したいとき。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有のスキーマ・環境をそのまま流用すること

## 環境と依存
Runtime: universal; SSR: compatible

- 対象の DB（PostgreSQL / Supabase）で実行できること。

## 配置する実装
- immutablePublishedRecordsTrigger.sql

## 導入手順
1. 対象環境と既存スキーマ／構成を確認する。
2. immutablePublishedRecordsTrigger.sql を配置し、名前・パスを調整する。
3. example.sql を参考に適用・実行する。

## 使用例
- example.sql

## 調整できる箇所
- 名前・パス・環境変数を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 個別環境との組み合わせは未検証。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- ステージング環境で適用・実行して結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/INBOX/supabase/migrations/202610060006_immutable_records.sql",
    "commit": "ff75d8c1e077a39de0a66300334d519d723d1198",
    "sha256": "25a564c7e0209d94050c3ddd991b52871d960839c8f4a64518838920d30fd62d",
    "modified": false,
    "scannedFrom": "Desktop/INBOX/supabase/migrations/202610060006_immutable_records.sql"
  },
  "provenance": [
    {
      "file": "immutablePublishedRecordsTrigger.sql",
      "path": "Desktop/INBOX/supabase/migrations/202610060006_immutable_records.sql",
      "commit": "ff75d8c1e077a39de0a66300334d519d723d1198",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
