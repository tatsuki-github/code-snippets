# 応答の圧縮（Accept-Encoding の交渉・gzip / deflate / br）

ID: 0dd22434-a31b-4ed3-b3f3-e5ad8b244437
Revision: 1
Fingerprint: 1d3326582bd54858d8189ce29f3d2e3ccf9bbb79125bf676203920a4120a920f

## 用途
Accept-Encoding の q 値を RFC 9110 どおりに解釈して方式を選び、CompressionStream で圧縮する。小さい本文・圧縮済みの形式・Range・no-transform は圧縮せず、Vary と弱い ETag を付ける。
- 応答の圧縮（Accept-Encoding の交渉・gzip / deflate / br）が必要な案件の実装で。
- Accept-Encoding の q 値を RFC 9110 どおりに解釈して方式を選び、CompressionStream で圧縮する。小さい本文・圧縮済みの形式・Range・no-transform は圧縮せず、Vary と弱い ETag を付ける。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- contentEncoding.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル contentEncoding.ts を同じフォルダへ配置し、import パスを調整する。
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
- br は CompressionStream の標準に無いため、Node.js の zlib などを compressors で渡す。CDN が圧縮する構成ではアプリ側で二重に圧縮しない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（contentEncoding.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/contentEncoding.ts",
    "commit": null,
    "sha256": "22c32be6dc59374a7b97dd1539e1dc415aa5afe2918098eb195b5c7ee9548756",
    "modified": false
  },
  "provenance": [
    {
      "file": "contentEncoding.ts",
      "path": "scripts/catalog/biz-library/contentEncoding.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
