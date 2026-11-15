# SQLite 用の UserStore（認証 API とロール付与・テナント所属を同一トランザクションで）

ID: 3fea3bdc-1471-4a04-91ff-7247db25e38a
Revision: 13
Fingerprint: dad9a018be09bfea577ed48b760d51337057cd57a2ffc0c236a1b36cfe23df21

## 用途
authApi の UserStore を rbac_schema.sql に対して実装する。作成とロール付与を 1 トランザクションにし、onCreate で案件固有の追加処理（テナント所属など）も同じトランザクションに入れる。
- SQLite 用の UserStore（認証 API とロール付与・テナント所属を同一トランザクションで）が必要な案件の立ち上げで。
- authApi の UserStore を rbac_schema.sql に対して実装する。作成とロール付与を 1 トランザクションにし、onCreate で案件固有の追加処理（テナント所属など）も同じトランザクションに入れる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: node; SSR: compatible
- sqlite: 対応バージョン未確認 (builtin) 標準ライブラリ。
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。
- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- sqliteUserStore.ts
- authApi.ts
- httpApp.ts
- validateInput.ts
- jwt.ts
- passwordHash.ts
- sqliteDb.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル sqliteUserStore.ts、authApi.ts、httpApp.ts、validateInput.ts、jwt.ts、passwordHash.ts、sqliteDb.ts を配置する。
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
- rbac_schema.sql（users / roles / user_roles）が前提。roles に無いロール名は例外にする（黙って無権限のユーザーを作らない）。メールの重複は例外ではなく戻り値 email_taken で返す点に注意（外側のトランザクションの中で呼ぶ場合は、email_taken のときに自分で例外を投げて全体を取り消す。投げないと、同じトランザクションで作った組織などの行だけが残る）。複数ロールの優先順は rolePriority で指定する。
- 統合テスト（ダミー案件 knowledge-chat）と tests/scaffold-sqlite-users.test.ts で、ロール優先・重複メール・未知のロール・onCreate の取り消しを確認済み。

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
    "path": "scripts/catalog/scaffold-library/sqliteUserStore.ts",
    "commit": null,
    "sha256": "43dde68328e00eb6498d59b0557260d9ffb056a4d0f6296573bc1e7a732a9e0f",
    "modified": false
  },
  "provenance": [
    {
      "file": "sqliteUserStore.ts",
      "path": "scripts/catalog/scaffold-library/sqliteUserStore.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "authApi.ts",
      "path": "scripts/catalog/scaffold-library/authApi.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "httpApp.ts",
      "path": "scripts/catalog/scaffold-library/httpApp.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "validateInput.ts",
      "path": "scripts/catalog/scaffold-library/validateInput.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "jwt.ts",
      "path": "scripts/catalog/scaffold-library/jwt.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "passwordHash.ts",
      "path": "scripts/catalog/scaffold-library/passwordHash.ts",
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
