# SQLite 用の汎用 Repository（CRUD API 一式と組み合わせる）

ID: d11c14c1-07f9-4997-ae3e-8ef7ead5fdb8
Revision: 15
Fingerprint: ae29e29c86bed7d842390fe9592e19a449cb20e69bad4a34c50b462444a3db02

## 用途
エンティティのキーと列名の対応を宣言するだけで、一覧（ページング・並び替え・部分一致検索）・取得・作成・更新（楽観ロック）・削除を実装する。制約違反は 409 に変換する。
- SQLite 用の汎用 Repository（CRUD API 一式と組み合わせる）が必要な案件の立ち上げで。
- エンティティのキーと列名の対応を宣言するだけで、一覧（ページング・並び替え・部分一致検索）・取得・作成・更新（楽観ロック）・削除を実装する。制約違反は 409 に変換する。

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
- sqliteRepository.ts
- crudResource.ts
- httpApp.ts
- validateInput.ts
- sqliteDb.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル sqliteRepository.ts、crudResource.ts、httpApp.ts、validateInput.ts、sqliteDb.ts を配置する。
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
- id は INTEGER PRIMARY KEY、version は INTEGER 列が前提。列名・テーブル名は固定の識別子のみ（入力値は常にプレースホルダー）。テナント分離が必要なら Repository を包んで条件を足す。結合や集計は専用のクエリを書く。
- 統合テスト（ダミー案件 salon-booking）と tests/scaffold-booking.test.ts で、LIKE のワイルドカード無効化・楽観ロック・一意制約の 409 を確認済み。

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
    "path": "scripts/catalog/scaffold-library/sqliteRepository.ts",
    "commit": null,
    "sha256": "142e9ca01dc8271346a1da53e27988fe23aa568f894098ef41ae522e5eb7c859",
    "modified": false
  },
  "provenance": [
    {
      "file": "sqliteRepository.ts",
      "path": "scripts/catalog/scaffold-library/sqliteRepository.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "crudResource.ts",
      "path": "scripts/catalog/scaffold-library/crudResource.ts",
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
      "file": "sqliteDb.ts",
      "path": "scripts/catalog/scaffold-library/sqliteDb.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
