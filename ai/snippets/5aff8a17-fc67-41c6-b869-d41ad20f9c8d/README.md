# 金額の整数演算・按分・通貨整形

ID: 5aff8a17-fc67-41c6-b869-d41ad20f9c8d
Revision: 6
Fingerprint: 9241a8eab3cfc326f4b9238a4142ac45769049040a2e664a1c44e6fb2ff038ce

## 用途
金額を最小通貨単位の整数で扱い、丸め（四捨五入・切り捨て・切り上げ・五捨六入・銀行丸め）・按分（最大剰余法）・文字列変換・整形を行う。
- 金額の整数演算・按分・通貨整形が必要な案件の実装で。
- 金額を最小通貨単位の整数で扱い、丸め（四捨五入・切り捨て・切り上げ・五捨六入・銀行丸め）・按分（最大剰余法）・文字列変換・整形を行う。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- money.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル money.ts を同じフォルダへ配置し、import パスを調整する。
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
- 対応通貨は EXPONENT の表に定義したものだけ。必要な通貨を追加する。Number の安全整数範囲を超える金額（桁数が極端に大きい）は bigint 化が必要。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（money.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/money.ts",
    "commit": null,
    "sha256": "ba20bab03218ba93e1079f1777ce87699ec0fbf00213a99dee2aa2dbfb7f1837",
    "modified": false
  },
  "provenance": [
    {
      "file": "money.ts",
      "path": "scripts/catalog/biz-library/money.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
