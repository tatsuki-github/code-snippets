# 全角・半角・かな変換と検索用正規化

ID: 3e12f2af-4553-4584-b75f-ef6347beb58f
Revision: 4
Fingerprint: ac81f948ee04521955ad07b4f45f8a28f993286f11d4532e754d516fd739d13c

## 用途
全角/半角英数、ひらがな/カタカナ、半角カナ（濁点）変換と、名寄せ・検索用の正規化。銀行の振込人名義の正規化(法人格の略記ｶ)・半角カナ・小書き文字)にも対応。
- 全角・半角・かな変換と検索用正規化が必要な案件の実装で。
- 全角/半角英数、ひらがな/カタカナ、半角カナ（濁点）変換と、名寄せ・検索用の正規化。銀行の振込人名義の正規化(法人格の略記ｶ)・半角カナ・小書き文字)にも対応。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- kana.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル kana.ts を同じフォルダへ配置し、import パスを調整する。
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
- 漢字の読みや異体字の同一視は行わない。検索の厳密な同一性は用途に応じて別途考慮すること。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（kana.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/kana.ts",
    "commit": null,
    "sha256": "3b442dfdd3e778862b82d5abc6f67431f86dade13293d2acd6ed1a48bce73b75",
    "modified": false
  },
  "provenance": [
    {
      "file": "kana.ts",
      "path": "scripts/catalog/biz-library/kana.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
