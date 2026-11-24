# 漢数字・日本語の金額表記と数値の相互変換（大字・万億の位取り）

ID: 763deb33-f5ef-413c-8bd4-73a781d2180f
Revision: 1
Fingerprint: b4b7e729105a634ce99cc3a86cfeaf24e57364976e63082f2352c2bdc98fed4f

## 用途
「千二百三十四」「１２億３４５６万」「3.5万円」「金壱萬弐阡円也」「マイナス五百」などを数値にし、数値を漢数字・大字（領収書）・位取り表記・「1億2345万」の形にする。あいまいな表記は推測せず null。
- 漢数字・日本語の金額表記と数値の相互変換（大字・万億の位取り）が必要な案件の実装で。
- 「千二百三十四」「１２億３４５６万」「3.5万円」「金壱萬弐阡円也」「マイナス五百」などを数値にし、数値を漢数字・大字（領収書）・位取り表記・「1億2345万」の形にする。あいまいな表記は推測せず null。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- kanjiNumber.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル kanjiNumber.ts を同じフォルダへ配置し、import パスを調整する。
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
- 京（10^16）の位まで。Number で正確なのは 2^53 未満なので、それ以上は parseJapaneseBigInt を使う。「約」「以上」などの付いた表記は読まない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（kanjiNumber.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/kanjiNumber.ts",
    "commit": null,
    "sha256": "93b491736761ef3622782af6d6f79aad87647e2a2470053bfa5e83bb97e44467",
    "modified": false
  },
  "provenance": [
    {
      "file": "kanjiNumber.ts",
      "path": "scripts/catalog/pc-library/kanjiNumber.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
