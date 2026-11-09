# 自作 MCP サーバーの最小テンプレート（stdio）

ID: 3bb27323-9a0c-4cf3-aec1-19fbd8f6a7ed
Revision: 1
Fingerprint: 4841c47812795e088f2164c9f62a26484fa387cdd09bcd3ae732013192dbdd3a

## 用途
JSON-RPC 2.0 の initialize/ping/tools/list/tools/call を実装し、引数をスキーマ検証、例外は isError で返す。stdio 待受つき。
- 自作 MCP サーバーの最小テンプレート（stdio）が必要な案件の実装で。
- JSON-RPC 2.0 の initialize/ping/tools/list/tools/call を実装し、引数をスキーマ検証、例外は isError で返す。stdio 待受つき。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- mcpServerTemplate.ts
- structuredOutput.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル mcpServerTemplate.ts、structuredOutput.ts を同じフォルダへ配置し、import パスを調整する。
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
- stdout はプロトコル専用でログは stderr へ。resources/prompts・認証付きの HTTP 接続が必要なら公式 SDK を使う。副作用のあるツールは run 内で権限確認を行う。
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
    "path": "scripts/catalog/biz-library/mcpServerTemplate.ts",
    "commit": null,
    "sha256": "01ab1986dc5571accbad964a04ef712dc9a0c6f27cf20caec0fa1bdb6620b852",
    "modified": false
  },
  "provenance": [
    {
      "file": "mcpServerTemplate.ts",
      "path": "scripts/catalog/biz-library/mcpServerTemplate.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "structuredOutput.ts",
      "path": "scripts/catalog/biz-library/structuredOutput.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
