# イベントソーシングの保存層（追記専用・楽観的同時実行・冪等・プロジェクション）

ID: ff604fbf-6a48-4708-8578-dcd088abcdb8
Revision: 2
Fingerprint: 884439306b497c6e1e650ab7af57000165444cc8d37b240a135242fb833d6e8c

## 用途
状態を更新せず「起きたこと」を追記専用で保存する SQLite の保存層。読んだ版を指定した追記（衝突は ConcurrencyError）、冪等キーでの再送対策、スナップショット、チェックポイントと同一トランザクションで参照用の表を更新するプロジェクション（再構築つき）。
- イベントソーシングの保存層（追記専用・楽観的同時実行・冪等・プロジェクション）が必要な案件の立ち上げで。
- 状態を更新せず「起きたこと」を追記専用で保存する SQLite の保存層。読んだ版を指定した追記（衝突は ConcurrencyError）、冪等キーでの再送対策、スナップショット、チェックポイントと同一トランザクションで参照用の表を更新するプロジェクション（再構築つき）。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: node; SSR: compatible
- sqlite: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。
- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- eventStore.ts
- sqliteDb.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル eventStore.ts、sqliteDb.ts を配置する。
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
- イベントの形（data の構造）を後から変える場合は、読み込み時に古い形を新しい形へ変換する（アップキャスト）層を reducer の前に置く。イベントは削除できないため、個人情報は data に直接入れず別の表の参照にするか暗号化する（消去要求に備える）。SQLite の単一ライターを前提とし、複数台に分ける場合は PostgreSQL 等で同じ設計（版の一意制約）にする。プロジェクションの handler は同じ入力に同じ結果を返す関数にする。
- 統合テスト（ダミー案件 invoice-inbox）と tests/scaffold-event-store.test.ts で、衝突・冪等な追記・追記専用のトリガー・スナップショットの同値性・プロジェクションの二重反映なし/再構築を確認済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.ts の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/eventStore.ts",
    "commit": null,
    "sha256": "fcfe3b2037640605ff41a9a2e1c6cf0867af8aceb55c3fa402e56d38b1c59e4f",
    "modified": false
  },
  "provenance": [
    {
      "file": "eventStore.ts",
      "path": "scripts/catalog/scaffold-library/eventStore.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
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
