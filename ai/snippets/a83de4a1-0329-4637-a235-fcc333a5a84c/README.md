# パスワードのハッシュ化と検証（scrypt）

ID: a83de4a1-0329-4637-a235-fcc333a5a84c
Revision: 2
Fingerprint: 8efbc3690115ca111765da0c68e0f027a9e148a14557e5a320e450069be242ae

## 用途
scrypt でパスワードをハッシュ化し、定数時間で検証する。再ハッシュ判定付き。
- パスワードのハッシュ化と検証（scrypt）が必要な案件の実装で。
- scrypt でパスワードをハッシュ化し、定数時間で検証する。再ハッシュ判定付き。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- passwordHash.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル passwordHash.ts を同じフォルダへ配置し、import パスを調整する。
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
- Node.js 標準の node:crypto が必要（Workers では使えない）。1 回あたり約 100ms の CPU を使うため、ログイン試行のレート制限と併用すること。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（passwordHash.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/passwordHash.ts",
    "commit": null,
    "sha256": "cad98a52a1bef6f172acd27e2e8c5059d7e151a383353e855e26ca00697b4cb8",
    "modified": false
  },
  "provenance": [
    {
      "file": "passwordHash.ts",
      "path": "scripts/catalog/biz-library/passwordHash.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
