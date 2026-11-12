# SQL の CREATE TABLE から ER 図（Mermaid）とテーブル定義書（Markdown）を作る

ID: b6db7d29-be44-430d-92f5-05fd1b228964
Revision: 1
Fingerprint: 55b7aec72fa249de096c69cec4c4f61027d2418d0bcdac887f93b700bb5b8688

## 用途
スキーマの SQL（PostgreSQL / MySQL / SQLite の一般的な書き方）を解析し、表・列・型・必須・既定値・主キー・一意制約・外部キーを取り出して、Mermaid の erDiagram とテーブル定義書を作る。設計書・引き継ぎ資料を SQL から作り直せるようにする。
- SQL の CREATE TABLE から ER 図（Mermaid）とテーブル定義書（Markdown）を作るが必要な案件の実装で。
- スキーマの SQL（PostgreSQL / MySQL / SQLite の一般的な書き方）を解析し、表・列・型・必須・既定値・主キー・一意制約・外部キーを取り出して、Mermaid の erDiagram とテーブル定義書を作る。設計書・引き継ぎ資料を SQL から作り直せるようにする。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- sqlToMermaid.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル sqlToMermaid.ts を同じフォルダへ配置し、import パスを調整する。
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
- データベースには接続せず、SQL の文字列だけを読む（実際のデータベースとの一致は利用先で確認する）。ビュー・インデックス・トリガー・CHECK の中身・パーティション・方言固有の構文は読み飛ばす。ALTER TABLE は主キー・一意制約・外部キーの追加だけを反映する（列の追加・削除は反映しない）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（sqlToMermaid.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/sqlToMermaid.ts",
    "commit": null,
    "sha256": "bd4e69fcc2fe5c6c31517f82ff4c5c229a9f4eb2156fcd9033bf27af0da37f15",
    "modified": false
  },
  "provenance": [
    {
      "file": "sqlToMermaid.ts",
      "path": "scripts/catalog/biz-library/sqlToMermaid.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
