# 冪等性キーの SQLite 版（再起動をまたいで二重実行を防ぐ）

ID: 0bf8f809-a901-44f4-ab42-a3e44433567b
Revision: 3
Fingerprint: b89bdd3e79a259bbb12e8a4ef8b1d7c5c74d3c02cfbfcfb51fc7cc8b893ff2ad

## 用途
Idempotency-Key を SQLite に保存し、処理の実行と結果の記録を同じトランザクションにする。成功したときだけ記録され、再送には保存済みの結果を返す。注文・決済向け。
- 冪等性キーの SQLite 版（再起動をまたいで二重実行を防ぐ）が必要な案件の立ち上げで。
- Idempotency-Key を SQLite に保存し、処理の実行と結果の記録を同じトランザクションにする。成功したときだけ記録され、再送には保存済みの結果を返す。注文・決済向け。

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
- sqliteIdempotency.ts
- sqliteDb.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル sqliteIdempotency.ts、sqliteDb.ts を配置する。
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
- 処理は同期関数で書く（node:sqlite は同期）。中で transaction() を使ってよい（入れ子は SAVEPOINT）。結果は JSON で表せる値にする。scope には利用者 ID を渡す。外部 API の呼び出しのような取り消せない副作用は、この仕組みだけでは二重実行を防げない（先に記録する設計が別途必要）。定期的に purgeExpired を呼ぶ。
- 統合テスト（ダミー案件 b2b-market）と tests/scaffold-sqlite-idempotency.test.ts で、失敗時の巻き戻し・入れ子の transaction・内容違いの拒否・期限切れを確認済み。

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
    "path": "scripts/catalog/scaffold-library/sqliteIdempotency.ts",
    "commit": null,
    "sha256": "f4ad1aed606ac739be8e4c0c28144a6c862d9bf0f4e63b1cef8a7bda876843fd",
    "modified": false
  },
  "provenance": [
    {
      "file": "sqliteIdempotency.ts",
      "path": "scripts/catalog/scaffold-library/sqliteIdempotency.ts",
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
