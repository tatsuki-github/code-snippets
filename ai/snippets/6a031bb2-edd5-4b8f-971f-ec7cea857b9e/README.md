# WordPress 移行前の監査（ショートコード・ページビルダー・動的ブロック・カスタムフィールド・スラッグ・メディア・内部リンクと、移行先で落ちる点の一覧）

ID: 6a031bb2-edd5-4b8f-971f-ec7cea857b9e
Revision: 3
Fingerprint: 7bac3cfbd3016ca9ae8ca8f9ea699097571407d02d9a6eac197f443f491694ab

## 用途
WXR から、投稿タイプ × ステータスの件数、ショートコード（展開できる/できない）、ページビルダー（Elementor・Divi・WPBakery・Beaver・SiteOrigin）、サーバー側で描画する動的ブロックとプラグインのブロック、カスタムフィールド（ACF・SEO プラグイン・その他）、独自タクソノミー、%エンコードや重複や空のスラッグ、日付の問題、取り込めないメディアのホスト、本文内の旧サイトへのリンク、パスワード保護・メニュー・コメントを洗い出し、移行先の取り込みの既知の挙動（公式ドキュメント・ソース）に照らした注意点を重大度・件数つきで返す。Markdown に出力できる。
- WordPress 移行前の監査（ショートコード・ページビルダー・動的ブロック・カスタムフィールド・スラッグ・メディア・内部リンクと、移行先で落ちる点の一覧）が必要な案件の実装で。
- WXR から、投稿タイプ × ステータスの件数、ショートコード（展開できる/できない）、ページビルダー（Elementor・Divi・WPBakery・Beaver・SiteOrigin）、サーバー側で描画する動的ブロックとプラグインのブロック、カスタムフィールド（ACF・SEO プラグイン・その他）、独自タクソノミー、%エンコードや重複や空のスラッグ、日付の問題、取り込めないメディアのホスト、本文内の旧サイトへのリンク、パスワード保護・メニュー・コメントを洗い出し、移行先の取り込みの既知の挙動（公式ドキュメント・ソース）に照らした注意点を重大度・件数つきで返す。Markdown に出力できる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- wpMigrationAudit.ts
- wxrParse.ts
- wpContent.ts
- wpRedirects.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル wpMigrationAudit.ts、wxrParse.ts、wpContent.ts、wpRedirects.ts を同じフォルダへ配置し、import パスを調整する。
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
- 注意点の文言は移行先（EmDash）の取り込みの公開情報に基づく。実環境の挙動は変わりうるので、「可能性」とあるものは試験の取り込みで確認する。Gutenberg のブロックの判定はコメントの区切りのみ。SEO プラグイン・ページビルダーの網羅は主なものだけ。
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
    "path": "scripts/catalog/biz-library/wpMigrationAudit.ts",
    "commit": null,
    "sha256": "706c37b0e104eff4676e58bbdb3788f032ad31fd816cc708e68ef86d5b3ee725",
    "modified": false
  },
  "provenance": [
    {
      "file": "wpMigrationAudit.ts",
      "path": "scripts/catalog/biz-library/wpMigrationAudit.ts",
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
      "file": "wpContent.ts",
      "path": "scripts/catalog/biz-library/wpContent.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "wpRedirects.ts",
      "path": "scripts/catalog/biz-library/wpRedirects.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
