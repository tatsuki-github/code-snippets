# 構造化ログ（JSON Lines・リクエスト文脈・秘密情報のマスク）

ID: 522203c2-a83b-4d78-93d1-b61722030b00
Revision: 1
Fingerprint: 13a11c7569354d20707fb1f7d705aba7e73038be4dabc91b8ec046aa092284d9

## 用途
1 行 1 JSON のログを出し、AsyncLocalStorage でリクエスト ID などを自動で付ける。password・token などの値を入れ子でも隠し、Error を分解し、循環参照でも落ちない。
- 構造化ログ（JSON Lines・リクエスト文脈・秘密情報のマスク）が必要な案件の実装で。
- 1 行 1 JSON のログを出し、AsyncLocalStorage でリクエスト ID などを自動で付ける。password・token などの値を入れ子でも隠し、Error を分解し、循環参照でも落ちない。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- async_hooks: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- structuredLogger.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル structuredLogger.ts を同じフォルダへ配置し、import パスを調整する。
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
- Node.js の AsyncLocalStorage を使う（Cloudflare Workers では nodejs_compat が必要）。大量のログはバッファリングする出力先を渡す。個人情報のマスクはキー名による判定なので、本文中の値までは検出しない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（structuredLogger.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/structuredLogger.ts",
    "commit": null,
    "sha256": "ab202abf009168dfa0134b569e961663da666c5238455e87a49ebfcb244c74f3",
    "modified": false
  },
  "provenance": [
    {
      "file": "structuredLogger.ts",
      "path": "scripts/catalog/biz-library/structuredLogger.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
