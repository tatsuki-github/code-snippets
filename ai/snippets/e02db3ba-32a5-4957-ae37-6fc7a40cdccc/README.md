# SQLite のマイグレーション実行（チェックサム・同時起動対策・関数での移行）

ID: e02db3ba-32a5-4957-ae37-6fc7a40cdccc
Revision: 1
Fingerprint: d54f6115e024c0d0349c09adfd815c13610baaa0c83ee553741e740826e17e5d

## 用途
未適用のマイグレーションを version 順に 1 件ずつトランザクションで適用し、適用済みの SQL の書き換えをチェックサムで検出する。BEGIN IMMEDIATE で二重適用を防ぎ、関数でのデータ移行と事前の計画表示に対応。
- SQLite のマイグレーション実行（チェックサム・同時起動対策・関数での移行）が必要な案件の実装で。
- 未適用のマイグレーションを version 順に 1 件ずつトランザクションで適用し、適用済みの SQL の書き換えをチェックサムで検出する。BEGIN IMMEDIATE で二重適用を防ぎ、関数でのデータ移行と事前の計画表示に対応。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- sqlite: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。

## 配置する実装
- sqliteMigrations.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル sqliteMigrations.ts を同じフォルダへ配置し、import パスを調整する。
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
- 前進のみ（down は持たない）。失敗時は新しい version で直す。長時間のテーブル書き換えはロックを取り続けるので、大きな表は分割して移行する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（sqliteMigrations.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/sqliteMigrations.ts",
    "commit": null,
    "sha256": "b32e3ef20ceb699e635920b3626027049b94f390a309dc169a53f29506c5967c",
    "modified": false
  },
  "provenance": [
    {
      "file": "sqliteMigrations.ts",
      "path": "scripts/catalog/biz-library/sqliteMigrations.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
