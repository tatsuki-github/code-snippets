# WordPress 本文の移行前処理（ショートコードの展開・本文内の旧サイト内部リンクの新パスへの書き換え。HTML / Portable Text）

ID: 25d414ad-7f21-42ee-9be2-e1b71abb01d2
Revision: 2
Fingerprint: d108c4dc1d1f2277f919695ae94cf2210fa9b52e8b6c75a4f4c288b031f3bb53

## 用途
[name attr="v"]本文[/name] 形式のショートコードの検出と展開（caption・gallery・embed・audio・video を Gutenberg のブロックのマークアップにして、後段の変換器が画像・ギャラリー・埋め込みにできるようにする。未登録のものは残して名前と件数を返す。<pre>・<code> の中とエスケープ [[x]] は扱わない）。本文中の旧サイトの投稿へのリンク（パーマリンク・?p=123・?page_id=45・日本語パス）を新しいパスへ書き換える（HTML と Portable Text。メディアは数えるだけ、解決できないものは一覧にする）。
- WordPress 本文の移行前処理（ショートコードの展開・本文内の旧サイト内部リンクの新パスへの書き換え。HTML / Portable Text）が必要な案件の実装で。
- [name attr="v"]本文[/name] 形式のショートコードの検出と展開（caption・gallery・embed・audio・video を Gutenberg のブロックのマークアップにして、後段の変換器が画像・ギャラリー・埋め込みにできるようにする。未登録のものは残して名前と件数を返す。<pre>・<code> の中とエスケープ [[x]] は扱わない）。本文中の旧サイトの投稿へのリンク（パーマリンク・?p=123・?page_id=45・日本語パス）を新しいパスへ書き換える（HTML と Portable Text。メディアは数えるだけ、解決できないものは一覧にする）。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- wpContent.ts
- wpRedirects.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル wpContent.ts、wpRedirects.ts を同じフォルダへ配置し、import パスを調整する。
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
- HTML の厳密な解析はしない（a タグの href と <pre>・<code> の区切りだけ）。ショートコードの展開結果は Gutenberg のブロックのマークアップなので、変換先がそれを理解することが前提（EmDash の取り込みは Gutenberg を Portable Text に変換する）。gallery は全画像の URL が分かるときだけ展開する。フォームなどプラグイン由来のものは置き換え先を人が決める。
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
    "path": "scripts/catalog/biz-library/wpContent.ts",
    "commit": null,
    "sha256": "a87c69ecb8c2039c9ae772dfec5f86aa2cfe6bc99cd8f70a6d50f6e2c4f8c711",
    "modified": false
  },
  "provenance": [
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
