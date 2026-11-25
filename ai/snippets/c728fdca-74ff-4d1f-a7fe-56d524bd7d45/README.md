# テストデータのファクトリー（既定値・連番・トレイト・深い上書き・関連データ・保存）

ID: c728fdca-74ff-4d1f-a7fe-56d524bd7d45
Revision: 2
Fingerprint: 36b761bacbfe6109c5161c25e0be00f66d9b516a5583cb3f828bc37cd22736d8

## 用途
モデルごとに既定値と連番を定義し、テストでは意味のある項目だけを上書きして作る。admin・停止中などの状態はトレイトとしてまとめ、関連データは呼ばれたときに別のファクトリーで作る。resetSequences でテストごとに連番を戻せる。
- テストデータのファクトリー（既定値・連番・トレイト・深い上書き・関連データ・保存）が必要な案件の実装で。
- モデルごとに既定値と連番を定義し、テストでは意味のある項目だけを上書きして作る。admin・停止中などの状態はトレイトとしてまとめ、関連データは呼ばれたときに別のファクトリーで作る。resetSequences でテストごとに連番を戻せる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- testFactory.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル testFactory.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- 既定値に関数を書くと連番から値を作る関数として呼ばれる（関数そのものを値にしたい項目は onBuild で入れる）。上書きで undefined を渡した項目は無視される。連番はプロセス内だけで、並列のテストファイル間では独立。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（testFactory.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/testFactory.ts",
    "commit": null,
    "sha256": "ffd3c95625f51a3824bfd6ab12e28cd19016bf2ea072308d619e4c13ab75270d",
    "modified": false
  },
  "provenance": [
    {
      "file": "testFactory.ts",
      "path": "scripts/catalog/biz-library/testFactory.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
