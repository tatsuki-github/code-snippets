# 個人アシスタントの不足条件を聞き返すタスク受付

ID: a4ffe449-d012-43a2-994a-31a7a963d0df
Revision: 2
Fingerprint: d0c5e0d5dcc328e802ea013ddd723e1e1b5249a91b930afd18c7f1f9e4ce7cfd

## 用途
信頼できる条件定義から入力候補を検査し、不足や曖昧さがある項目の質問だけを返します。
- 個人アシスタントの不足条件を聞き返すタスク受付が必要な案件の実装で。
- 信頼できる条件定義から入力候補を検査し、不足や曖昧さがある項目の質問だけを返します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- assistantClarificationSlots.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル assistantClarificationSlots.ts を同じフォルダへ配置し、import パスを調整する。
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
- 候補の型と選択肢は業務定義から設定します。本人の確認が必要な項目をモデルの推測で埋めない設計です。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（assistantClarificationSlots.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/assistantClarificationSlots.ts",
    "commit": null,
    "sha256": "f905894c979b2d2694f01a27db08519596ed38bae999e4703f560771e765d3f6",
    "modified": false
  },
  "provenance": [
    {
      "file": "assistantClarificationSlots.ts",
      "path": "scripts/catalog/biz-library/assistantClarificationSlots.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
