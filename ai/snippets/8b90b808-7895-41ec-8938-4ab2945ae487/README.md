# SQLite（node:sqlite）の接続・トランザクション・監査用操作者・Webhook 1回処理

ID: 8b90b808-7895-41ec-8938-4ab2945ae487
Revision: 3
Fingerprint: 03eeb9508695a1b43549b7f05768b85967f7e124cbf9db023c94a1e74249f6d5

## 用途
WAL・外部キー・ロック待ちの設定、BEGIN IMMEDIATE のトランザクション、監査ログ用の操作者設定（withActor）、Webhook など重複して届くイベントを 1 回だけ処理する processOnce。
- SQLite（node:sqlite）の接続・トランザクション・監査用操作者・Webhook 1回処理が必要な案件の立ち上げで。
- WAL・外部キー・ロック待ちの設定、BEGIN IMMEDIATE のトランザクション、監査ログ用の操作者設定（withActor）、Webhook など重複して届くイベントを 1 回だけ処理する processOnce。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: node; SSR: compatible
- sqlite: 対応バージョン未確認 (builtin) node:sqlite（Node.js 22.13 以上）。
- Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。
- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- sqliteDb.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル sqliteDb.ts を配置する。
3. example.ts を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.ts

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- Node.js 22.13 以上の node:sqlite（実験的機能）。関数に渡す処理は同期のみ（await を挟むと他のリクエストが割り込む）。外部 API 呼び出しはコミット後に行う。複数台構成では PostgreSQL 等へ置き換える。
- 統合テスト（ダミー案件 salon-booking）と tests/scaffold-booking.test.ts で、ロールバック・重複イベントの無視・失敗時の再処理を確認済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.ts の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/sqliteDb.ts",
    "commit": null,
    "sha256": "e6557ac88453e50d60d8693b2a7e75a62c738562f34d662ac4d2445c8dfdc358",
    "modified": false
  },
  "provenance": [
    {
      "file": "sqliteDb.ts",
      "path": "scripts/catalog/scaffold-library/sqliteDb.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
