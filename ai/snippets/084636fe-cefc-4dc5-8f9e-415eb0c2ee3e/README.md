# 翻訳の用語集（訳語の固定。翻訳前に用語を目印へ置き換えて戻す・禁止訳と訳語の抜けの検査）

ID: 084636fe-cefc-4dc5-8f9e-415eb0c2ee3e
Revision: 1
Fingerprint: 2379bdef72fb6e1e9928a059912342cdc8efc45946c87946fb127db68fa659aa

## 用途
機械翻訳・LLM 翻訳の前後で、決まった訳語を守らせる。翻訳前に原文中の用語（長い語を優先）を目印に置き換え、翻訳後に決まった訳語へ戻し、目印が消えた用語は missing として返す。翻訳後は、原文にある用語の訳語が訳文にあるか・禁止訳が混じっていないかを検査する。
- 翻訳の用語集（訳語の固定。翻訳前に用語を目印へ置き換えて戻す・禁止訳と訳語の抜けの検査）が必要な案件の実装で。
- 機械翻訳・LLM 翻訳の前後で、決まった訳語を守らせる。翻訳前に原文中の用語（長い語を優先）を目印に置き換え、翻訳後に決まった訳語へ戻し、目印が消えた用語は missing として返す。翻訳後は、原文にある用語の訳語が訳文にあるか・禁止訳が混じっていないかを検査する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- glossaryTranslation.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル glossaryTranslation.ts を同じフォルダへ配置し、import パスを調整する。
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
- 目印の置き換え方式は、翻訳器が目印を壊したり語順で活用が崩れたりすることがある（missing で検出し、再翻訳や人の確認に回す）。原語の活用形・複数形の自動対応はしない（必要な形を用語集に並べる）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（glossaryTranslation.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/glossaryTranslation.ts",
    "commit": null,
    "sha256": "f8dd206aad02d76de20f136696a5f415cb061bbf185281004facbec70f84ef60",
    "modified": false
  },
  "provenance": [
    {
      "file": "glossaryTranslation.ts",
      "path": "scripts/catalog/biz-library/glossaryTranslation.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
