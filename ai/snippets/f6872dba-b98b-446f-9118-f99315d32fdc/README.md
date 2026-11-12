# WordPress から EmDash への取り込み後の補完（カスタムフィールド・SEO・公開日・分類・byline を content_update の形で組み立てる）

ID: f6872dba-b98b-446f-9118-f99315d32fdc
Revision: 3
Fingerprint: 9df3ce4820635814f71bc0654ffd1e62473fa204bb206a17478c665d4f47def4

## 用途
WXR の投稿から、取り込み後の記事へ当てる更新内容（slug・data・publishedAt・seo・taxonomies・bylines）を組み立てる。カスタムフィールドは移行先のフィールドの型に合わせて変換（数値・真偽値・ACF の日付 Ymd・url の安全性・JSON・メディアの ID 解決）し、変換できないものは理由つきで返す。Yoast / Rank Math / All in One SEO のタイトル・説明・canonical・noindex を移行先の SEO に（%%title%% などは解決し、長さの上限に合わせる）。
- WordPress から EmDash への取り込み後の補完（カスタムフィールド・SEO・公開日・分類・byline を content_update の形で組み立てる）が必要な案件の実装で。
- WXR の投稿から、取り込み後の記事へ当てる更新内容（slug・data・publishedAt・seo・taxonomies・bylines）を組み立てる。カスタムフィールドは移行先のフィールドの型に合わせて変換（数値・真偽値・ACF の日付 Ymd・url の安全性・JSON・メディアの ID 解決）し、変換できないものは理由つきで返す。Yoast / Rank Math / All in One SEO のタイトル・説明・canonical・noindex を移行先の SEO に（%%title%% などは解決し、長さの上限に合わせる）。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- wpEmdashPatch.ts
- wxrParse.ts
- wpSlugs.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル wpEmdashPatch.ts、wxrParse.ts、wpSlugs.ts を同じフォルダへ配置し、import パスを調整する。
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
- 更新 API は読み取り時の版（_rev）が必要なので、読み取りと呼び出しは呼び出し側。EmDash の実在のフィールドの型は schema から取得して fieldTypes に渡す。リッチテキストの本文はここでは扱わない（本文の変換は取り込み機能）。SEO のタイトル上限 200・説明上限 500 は EmDash の入力の制約。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/wpEmdashPatch.ts",
    "commit": null,
    "sha256": "5226d86a4f60a3b862c9b868e486ae82d4996852d07da49d6d6bc2b7c62cc9a3",
    "modified": false
  },
  "provenance": [
    {
      "file": "wpEmdashPatch.ts",
      "path": "scripts/catalog/biz-library/wpEmdashPatch.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "wxrParse.ts",
      "path": "scripts/catalog/biz-library/wxrParse.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "wpSlugs.ts",
      "path": "scripts/catalog/biz-library/wpSlugs.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
