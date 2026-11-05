# updated_at_trigger（SQL）

ID: 2afc9a02-c374-4ad6-804a-1f35042fa927
Revision: 1
Fingerprint: 76d3c9453e2e0ff3294bc9b1c591bf4db573961ac8c5ceb50f3cbbe86329072c

## 用途
UPDATE 時に updated_at を自動更新する PostgreSQL トリガー。
- SQL で UPDATE 時に updated_at を自動更新する PostgreSQL トリガー必要があるとき。
- UPDATE 時に updated_at を自動更新する PostgreSQL トリガー。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- SQL の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- updated_at_trigger.sql

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル updated_at_trigger.sql を配置し、名前空間・パッケージ名を調整する。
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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/sql/updated_at_trigger.sql",
    "commit": null,
    "sha256": "10dfbadf2a59b4ab97ed89fc3edf4e2e49f362bedced8645e5e16dc9ba28fd2a",
    "modified": false
  },
  "provenance": [
    {
      "file": "updated_at_trigger.sql",
      "path": "scripts/catalog/lang-library/sql/updated_at_trigger.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
