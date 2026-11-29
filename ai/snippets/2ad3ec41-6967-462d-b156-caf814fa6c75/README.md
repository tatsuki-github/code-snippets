# 移行元と移行先の突き合わせ（コレクション + スラッグの照合・足りない/余分・状態と日付の違い・重複。WordPress → EmDash のステータス対応）

ID: 2ad3ec41-6967-462d-b156-caf814fa6c75
Revision: 2
Fingerprint: fbe776780acaba32b70a196d3e615de9dc32e01019b432d3b27f80a25b35465c

## 用途
移行元（WXR など）と移行先（CMS の一覧）をコレクション + スラッグ（%エンコードのデコード・NFC・小文字で照合）で突き合わせ、足りない・余分・状態の違い・日付の違い（許容差つき。タイムゾーンの取り違えを検出）・移行先の重複・コレクションごとの件数を返す。WordPress のステータスが移行先で何になるか（publish→published、private・pending→draft、未来の future→scheduled）の対応も持つ。
- 移行元と移行先の突き合わせ（コレクション + スラッグの照合・足りない/余分・状態と日付の違い・重複。WordPress → EmDash のステータス対応）が必要な案件の実装で。
- 移行元（WXR など）と移行先（CMS の一覧）をコレクション + スラッグ（%エンコードのデコード・NFC・小文字で照合）で突き合わせ、足りない・余分・状態の違い・日付の違い（許容差つき。タイムゾーンの取り違えを検出）・移行先の重複・コレクションごとの件数を返す。WordPress のステータスが移行先で何になるか（publish→published、private・pending→draft、未来の future→scheduled）の対応も持つ。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- inventoryDiff.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル inventoryDiff.ts を同じフォルダへ配置し、import パスを調整する。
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
- CMS 固有の取得（移行先の一覧の取得）は呼び出し側で行い、Entry の一覧にして渡す。本文の内容の一致（画像・リンク・書式）は見ない。件数・スラッグ・状態・日付だけ。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（inventoryDiff.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/inventoryDiff.ts",
    "commit": null,
    "sha256": "a88adcab359146dfd842f64cd97a33602b3f0d3a5186101311ababb4f6b66a54",
    "modified": false
  },
  "provenance": [
    {
      "file": "inventoryDiff.ts",
      "path": "scripts/catalog/biz-library/inventoryDiff.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
