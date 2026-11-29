# SCIM 2.0 グループのメンバー差分 PATCH 生成

ID: 51cdcb08-2948-4ed9-a919-e2e3ee133155
Revision: 2
Fingerprint: ebe8f552f03c858c0bc183bc6f8778e55ba95a89ec97ab0a3740c17cca2da784

## 用途
現在と希望のメンバー ID の集合から SCIM の追加・削除操作を組み立てる。削除フィルター内の ID は JSON 文字列としてエスケープする。
- SCIM 2.0 グループのメンバー差分 PATCH 生成が必要な案件の実装で。
- 現在と希望のメンバー ID の集合から SCIM の追加・削除操作を組み立てる。削除フィルター内の ID は JSON 文字列としてエスケープする。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- scimGroupPatch.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル scimGroupPatch.ts を同じフォルダへ配置し、import パスを調整する。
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
- Groups の PATCH 本文のみを生成する。HTTP 送信、利用先の実装差の確認、If-Match による同時更新の制御は呼び出し側で行う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（scimGroupPatch.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/scimGroupPatch.ts",
    "commit": null,
    "sha256": "225ef62822b30ccfd2d67154edfe6ff8e58d8f6afb79c2d7d8ede64f6d76edce",
    "modified": false
  },
  "provenance": [
    {
      "file": "scimGroupPatch.ts",
      "path": "scripts/catalog/biz-library/scimGroupPatch.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
