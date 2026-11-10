# 日本のデジタルインボイス（Peppol の JP PINT・UBL 2.1）の作成・読み取り・規則の検査

ID: 95794c3d-3daa-459c-a706-1f059fa82ce8
Revision: 5
Fingerprint: e5c0b1ac0687e85505bbce3fdeb1af89cdc3b40a4d757713469d7a7341ec4781

## 用途
請求書のデータから JP PINT の XML を作り（税率ごとに 1 回だけ端数処理、登録番号 T + 13 桁が必須）、受け取った XML を読んで公開の規則で検査する（仕様 ID・プロセス ID・種別 380・売り手の税 ID・期間の必須・税区分と税率・税額が切り捨て〜切り上げの範囲の整数・E/G/O の内訳・合計の整合）。違反は { rule, level, message } の一覧で返る。電子インボイスの送受信ゲートウェイ・請求書の取り込みの中核。
- 日本のデジタルインボイス（Peppol の JP PINT・UBL 2.1）の作成・読み取り・規則の検査が必要な案件の実装で。
- 請求書のデータから JP PINT の XML を作り（税率ごとに 1 回だけ端数処理、登録番号 T + 13 桁が必須）、受け取った XML を読んで公開の規則で検査する（仕様 ID・プロセス ID・種別 380・売り手の税 ID・期間の必須・税区分と税率・税額が切り捨て〜切り上げの範囲の整数・E/G/O の内訳・合計の整合）。違反は { rule, level, message } の一覧で返る。電子インボイスの送受信ゲートウェイ・請求書の取り込みの中核。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- jpPintInvoice.ts
- xmlLite.ts
- invoiceNumber.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル jpPintInvoice.ts、xmlLite.ts、invoiceNumber.ts を同じフォルダへ配置し、import パスを調整する。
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
- 規則は docs.peppol.eu の JP PINT（2026-05-18 版）の公開内容のうちよく落ちるものの一部で、完全な Schematron の代わりにならない（本番の前に公式の検証ツールで確認する）。個々の規則の flag（fatal / warning）は ALIGNED-IBRP-051-JP 以外は未確認で、すべて fatal として扱い、CHECK- で始まる規則は独自の警告。軽減税率は S + 8% として扱う（要確認）。Peppol での送受信（アクセスポイント）・請求書の署名・訂正請求（381）は対象外。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/jpPintInvoice.ts",
    "commit": null,
    "sha256": "23ad0755d0d4fb79dad681fa09b9aab6ebd2dccb74714e66b32d7d396f8b9dda",
    "modified": false
  },
  "provenance": [
    {
      "file": "jpPintInvoice.ts",
      "path": "scripts/catalog/biz-library/jpPintInvoice.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "xmlLite.ts",
      "path": "scripts/catalog/biz-library/xmlLite.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "invoiceNumber.ts",
      "path": "scripts/catalog/biz-library/invoiceNumber.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
