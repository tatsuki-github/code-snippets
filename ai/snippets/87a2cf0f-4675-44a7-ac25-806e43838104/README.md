# 同じ資源を操作するエージェントツールの競合直列化

ID: 87a2cf0f-4675-44a7-ac25-806e43838104
Revision: 2
Fingerprint: cd78ce8016de78b18f86d580a2be2a37932748ba618f4175f9c3c846b484ee50

## 用途
モデルが提案した並列操作から、同じ資源を変更する操作だけを順番に並べます。
- 同じ資源を操作するエージェントツールの競合直列化が必要な案件の実装で。
- モデルが提案した並列操作から、同じ資源を変更する操作だけを順番に並べます。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- agentToolConflictLayers.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル agentToolConflictLayers.ts を同じフォルダへ配置し、import パスを調整する。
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
- 資源キーはサーバーで正規化して渡します。実行時の外部ロックや並行ワーカーの調整は別に行います。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（agentToolConflictLayers.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/agentToolConflictLayers.ts",
    "commit": null,
    "sha256": "3f513ba3c3bd9654a0d514ab3af58ed74c9d880b17465b74d98af8138357e803",
    "modified": false
  },
  "provenance": [
    {
      "file": "agentToolConflictLayers.ts",
      "path": "scripts/catalog/biz-library/agentToolConflictLayers.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
