# 固定長レコードの読み書き（Shift_JIS のバイト幅・0 埋め・全角の境目の検出）

ID: fa462864-4e6a-4c22-a547-d53fe47f7514
Revision: 1
Fingerprint: 2aeac34656a60aa4a4bb2bff95e1c3d63d0231dc613323e2e2d4c7ec63a66874

## 用途
項目の並びを宣言して固定長の 1 行を読み書きする。幅は Shift_JIS のバイト数（半角 1・全角 2）で数え、全角が項目の境目をまたぐ位置・幅の超過・数字でない数値項目をエラーにする。ASCII と半角カナの 1 バイト文字の変換つき。
- 固定長レコードの読み書き（Shift_JIS のバイト幅・0 埋め・全角の境目の検出）が必要な案件の実装で。
- 項目の並びを宣言して固定長の 1 行を読み書きする。幅は Shift_JIS のバイト数（半角 1・全角 2）で数え、全角が項目の境目をまたぐ位置・幅の超過・数字でない数値項目をエラーにする。ASCII と半角カナの 1 バイト文字の変換つき。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- fixedWidth.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル fixedWidth.ts を同じフォルダへ配置し、import パスを調整する。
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
- 全角を含むファイルの Shift_JIS 変換（エンコード）は含まない（iconv-lite などを使う）。EBCDIC・パック形式の数値は扱わない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（fixedWidth.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/fixedWidth.ts",
    "commit": null,
    "sha256": "fcff0c91a1b7b04e5cd44d70cb05ef50f79f2d99326cf516bc9070b6baa93f01",
    "modified": false
  },
  "provenance": [
    {
      "file": "fixedWidth.ts",
      "path": "scripts/catalog/pc-library/fixedWidth.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
