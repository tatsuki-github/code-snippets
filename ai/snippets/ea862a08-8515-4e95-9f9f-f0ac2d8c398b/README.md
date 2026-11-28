# Cloudflare D1 のリポジトリ（D1 の prepare / bind・first / all / run・batch のトランザクション・キーセットのカーソルページング・UNIQUE 違反の判定・版による楽観ロック・migrations の SQL）

ID: ea862a08-8515-4e95-9f9f-f0ac2d8c398b
Revision: 2
Fingerprint: 9d64ff4ae7329b289d556fae540f500030f64199e8307cd29694065a2502542e

## 用途
D1ItemRepository で items とタグの表を読み書きする。prepare と bind（未定義の値を渡さない）、first / all / run、複数の文を batch で 1 つのトランザクションにする作成・更新、作成日時＋ID のキーセットのカーソルページング、json_each でページ内の item のタグを 1 つの bind でまとめて読むこと（bind の上限 100 を超えない）、UNIQUE / 外部キー違反のエラーの判定、版の列による楽観ロックをまとめる。表の定義は migrations 用の 0001_init.sql。
- Cloudflare Workers（Hono / D1）を新しい案件に組み込むときの土台として。
- D1ItemRepository で items とタグの表を読み書きする。prepare と bind（未定義の値を渡さない）、first / all / run、複数の文を batch で 1 つのトランザクションにする作成・更新、作成日時＋ID のキーセットのカーソルページング、json_each でページ内の item のタグを 1 つの bind でまとめて読むこと（bind の上限 100 を超えない）、UNIQUE / 外部キー違反のエラーの判定、版の列による楽観ロックをまとめる。表の定義は migrations 用の 0001_init.sql。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- @cloudflare/workers-types: ^5.20261128.0 (runtime) D1Database・D1PreparedStatement の型（import type だけ。npm install -D で入れる）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @cloudflare/workers-types。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- d1Repository.ts
- 0001_init.sql

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. d1Repository.ts、0001_init.sql を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（d1Repository.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- D1 には BEGIN / COMMIT がなく、batch に渡した文の並びが 1 つのトランザクションになる（途中の文の結果を見て分岐はできないので、更新は EXISTS の条件を付けた文を並べ、最後の UPDATE の changes で判定する）。bind に undefined を渡すとエラーになるので null にそろえる。DELETE ... LIMIT は使えない。外部キーは既定で有効（ON DELETE CASCADE が効く）。エラーは文字列（D1_ERROR: UNIQUE constraint failed ...）で判定するしかなく、文言が変わると判定が外れる。1 回のクエリの bind は 100 個まで。0001_init.sql は wrangler d1 migrations apply で適用する（ファイル名は migrations_dir に合わせる）。
- 同梱テスト（vitest。node:sqlite で 0001_init.sql を実行し、prepare / bind / batch を記録する偽の D1。batch は BEGIN / ROLLBACK で 1 トランザクションに、undefined の bind は拒否、エラーは D1_ERROR の接頭辞つき）で作成と取得、同名の UNIQUE 違反の判定、所有者ごとの分離、カーソルのページング（件数が割り切れる場合・同じ時刻の行の順序・limit の丸め・タグの読み込みを 1 つの bind に）、不正なカーソル、部分更新と版の不一致、batch の途中で失敗したとき（UNIQUE・CHECK 制約）の巻き戻し、他人の item の更新、タグの数・長さの上限、削除とタグの CASCADE、発行した SQL と bind の数を確認。Node 22（node:sqlite は実験的）で実行。本物の D1（wrangler dev・本番）での動作は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（d1Repository.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/workers/d1Repository.ts",
    "commit": null,
    "sha256": "69e5bc8ebcbd3204e378c7167f31f94c090f1d3fb8e2dd2a4129a06a5a5be195",
    "modified": false
  },
  "provenance": [
    {
      "file": "d1Repository.ts",
      "path": "scripts/catalog/stack-library/workers/d1Repository.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "0001_init.sql",
      "path": "scripts/catalog/stack-library/workers/0001_init.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
