# WordPress 移行の旧 URL のリダイレクト（投稿・固定ページ・アーカイブ・添付・日本語パスの %エンコード・検査と出力・404 からの救済）

ID: c3184deb-7abf-4229-9cfd-7054abcef5df
Revision: 2
Fingerprint: f22696531a5b3c67fadadfc6f2c6bd84caf4756dc7590b94781db95d13340de0

## 用途
WXR の各投稿の link（WordPress の正規 URL）を旧 URL とし、新しい URL へ向ける規則を作る。旧と新が同じなら作らず、日本語など非 ASCII のパスは大文字の %エンコード形とデコード形の両方を source にし、?p=123 などクエリ付きは別に返す。規則の検査（EmDash の制約・重複・自己リダイレクト・連鎖・ループ）、連鎖の整理、seed の redirects / Cloudflare の _redirects / CSV への出力、切り替え後の 404 ログからの追加候補の提案ができる。
- WordPress 移行の旧 URL のリダイレクト（投稿・固定ページ・アーカイブ・添付・日本語パスの %エンコード・検査と出力・404 からの救済）が必要な案件の実装で。
- WXR の各投稿の link（WordPress の正規 URL）を旧 URL とし、新しい URL へ向ける規則を作る。旧と新が同じなら作らず、日本語など非 ASCII のパスは大文字の %エンコード形とデコード形の両方を source にし、?p=123 などクエリ付きは別に返す。規則の検査（EmDash の制約・重複・自己リダイレクト・連鎖・ループ）、連鎖の整理、seed の redirects / Cloudflare の _redirects / CSV への出力、切り替え後の 404 ログからの追加候補の提案ができる。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- wpRedirects.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル wpRedirects.ts を同じフォルダへ配置し、import パスを調整する。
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
- クエリ付きの旧 URL（?p=123、?page_id=45）はパスだけの規則にできないので queryRules として返す。ホスト側（Cloudflare の規則など）で扱う。旧サイトのドメインをそのまま使い続ける切り替えを想定しており、新旧でドメインが違う場合は規則の destination に新ドメインの絶対 URL が必要（EmDash の seed は同じサイト内のパスのみ）。ページ送り・日付アーカイブ・フィードの細部は含めない。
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
    "path": "scripts/catalog/biz-library/wpRedirects.ts",
    "commit": null,
    "sha256": "169bd01ce74066837b6ff4b4988e6e5acaec855c705981a8b1aa3ee9648e272f",
    "modified": false
  },
  "provenance": [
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
