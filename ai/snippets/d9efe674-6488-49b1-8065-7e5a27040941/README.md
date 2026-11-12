# 請求書・見積書・納品書・領収書の HTML（A4 印刷 / PDF 保存・適格請求書の記載事項）

ID: d9efe674-6488-49b1-8065-7e5a27040941
Revision: 1
Fingerprint: 9de04e3771c8ab92daac07d7b0d42ad4e7d6261b5135ecfc462be810c61f56c8

## 用途
明細から、印刷と PDF 保存に向いた 1 枚の帳票 HTML を作る。登録番号・取引年月日・税率ごとの対価と消費税額・軽減税率の印を出し、税額は税率ごとに 1 回だけ端数処理する。適格請求書の記載事項の不足も返す。
- 請求書・見積書・納品書・領収書の HTML（A4 印刷 / PDF 保存・適格請求書の記載事項）が必要な案件の実装で。
- 明細から、印刷と PDF 保存に向いた 1 枚の帳票 HTML を作る。登録番号・取引年月日・税率ごとの対価と消費税額・軽減税率の印を出し、税額は税率ごとに 1 回だけ端数処理する。適格請求書の記載事項の不足も返す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- invoiceHtml.ts
- jpTax.ts
- money.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル invoiceHtml.ts、jpTax.ts、money.ts を同じフォルダへ配置し、import パスを調整する。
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
- HTML を作るだけで、PDF のバイト列は作らない（ブラウザの印刷、または Playwright などの page.pdf() で PDF にする）。フォントは閲覧環境のものを使うので、サーバーで PDF にする場合は日本語フォントを入れる。源泉徴収・複数通貨・押印の画像・複数ページにまたがる小計は扱わない。記載事項の検査は様式の確認であり、税務上の判断ではない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（invoiceHtml.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/invoiceHtml.ts",
    "commit": null,
    "sha256": "1145b29f84d0e33a151b109640545f3426fa8159d86ca6ad13c85369b41bee48",
    "modified": false
  },
  "provenance": [
    {
      "file": "invoiceHtml.ts",
      "path": "scripts/catalog/biz-library/invoiceHtml.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "jpTax.ts",
      "path": "scripts/catalog/biz-library/jpTax.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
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
