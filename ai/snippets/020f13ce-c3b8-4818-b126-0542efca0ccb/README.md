# WordPress の WXR（エクスポート XML）の読み取り（投稿・固定ページ・添付・用語・コメント・PHP のシリアライズ値のカスタムフィールド）

ID: 020f13ce-c3b8-4818-b126-0542efca0ccb
Revision: 2
Fingerprint: 894dd1149e48d057fb45696c0782ab66971adc9c3a792ba2074db9d120e8cbff

## 用途
WordPress の Tools → Export の XML（WXR）を、サイト情報・投稿者・用語（カテゴリ・タグ・独自タクソノミー）・投稿（投稿タイプ・ステータス・スラッグ・UTC の公開日・本文・添付 URL・用語・コメント）・カスタムフィールドの素のデータにする。PHP の serialize() 値（ACF のリピーターなど）は UTF-8 のバイト数どおりに展開し、壊れた値は文字列のまま警告に残して続ける。本文だけを差し替えた WXR の書き出し（rewriteWxrContent）もできる。移行前の監査・リダイレクトの生成・移行後の突き合わせの入力に使う。
- WordPress の WXR（エクスポート XML）の読み取り（投稿・固定ページ・添付・用語・コメント・PHP のシリアライズ値のカスタムフィールド）が必要な案件の実装で。
- WordPress の Tools → Export の XML（WXR）を、サイト情報・投稿者・用語（カテゴリ・タグ・独自タクソノミー）・投稿（投稿タイプ・ステータス・スラッグ・UTC の公開日・本文・添付 URL・用語・コメント）・カスタムフィールドの素のデータにする。PHP の serialize() 値（ACF のリピーターなど）は UTF-8 のバイト数どおりに展開し、壊れた値は文字列のまま警告に残して続ける。本文だけを差し替えた WXR の書き出し（rewriteWxrContent）もできる。移行前の監査・リダイレクトの生成・移行後の突き合わせの入力に使う。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- wxrParse.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル wxrParse.ts を同じフォルダへ配置し、import パスを調整する。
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
- 外部入力として扱うため、DOCTYPE の実体宣言は拒否し、深さ・サイズに上限を設けている（300MB まで。それ以上は分割して書き出す）。XML 全体を文字列で持つので、巨大なファイルはメモリを使う。wp:post_date はサイトのタイムゾーンの文字列のまま（UTC は dateGmt）。CMS への取り込みそのものは行わない。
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
    "path": "scripts/catalog/biz-library/wxrParse.ts",
    "commit": null,
    "sha256": "4735833dd1b2294b5c162e08689da31a092ee1815d4297038a9f0671be1d9d73",
    "modified": false
  },
  "provenance": [
    {
      "file": "wxrParse.ts",
      "path": "scripts/catalog/biz-library/wxrParse.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
