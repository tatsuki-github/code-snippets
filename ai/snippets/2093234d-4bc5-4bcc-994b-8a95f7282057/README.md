# upsert_counter（SQL）

ID: 2093234d-4bc5-4bcc-994b-8a95f7282057
Revision: 1
Fingerprint: 87ed6501c5ac75476d7579cd2d2bf9b92041d5f6030a6ab3829e56908b63794c

## 用途
INSERT ... ON CONFLICT で原子的にカウンターを加算する。
- SQL で INSERT ... ON CONFLICT で原子的にカウンターを加算する必要があるとき。
- INSERT ... ON CONFLICT で原子的にカウンターを加算する。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- SQL の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- upsert_counter.sql

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル upsert_counter.sql を配置し、名前空間・パッケージ名を調整する。
3. example.sql を参考に呼び出す（psql -f <file>.sql（PostgreSQL））。

## 使用例
- example.sql

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 未実行。ステージング DB で適用して確認する。
- 個別アプリとの組み合わせは未検証。

## 導入先での確認
- 対象プロジェクトのビルド／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/sql/upsert_counter.sql",
    "commit": null,
    "sha256": "1e94416aa2e0f3a311c339ea751f7205e4da173e6b76741c96a8cca9217290e5",
    "modified": false
  },
  "provenance": [
    {
      "file": "upsert_counter.sql",
      "path": "scripts/catalog/lang-library/sql/upsert_counter.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
