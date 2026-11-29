# recursive_hierarchy（SQL）

ID: 58be3e19-04f9-4642-9c25-8a69092985c6
Revision: 1
Fingerprint: 02783d47bfb27996badb6ce2984aa443f5ef73de011a600d47bbd186f102ce92

## 用途
再帰 CTE で階層（組織図・カテゴリ・スレッド）をたどる（配下すべて・祖先・深さとパス・循環の防止・配下の人数の集計）。
- SQL で 再帰 CTE で階層（組織図・カテゴリ・スレッド）をたどる（配下すべて・祖先・深さとパス・循環の防止・配下の人数の集計）必要があるとき。
- 再帰 CTE で階層（組織図・カテゴリ・スレッド）をたどる（配下すべて・祖先・深さとパス・循環の防止・配下の人数の集計）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- SQL の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- recursive_hierarchy.sql

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル recursive_hierarchy.sql を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/sql/recursive_hierarchy.sql",
    "commit": null,
    "sha256": "4dd5f3269306142088262e31baaf1c4b41c1a86a80ace9f41127312f68ed17b7",
    "modified": false
  },
  "provenance": [
    {
      "file": "recursive_hierarchy.sql",
      "path": "scripts/catalog/lang-library/sql/recursive_hierarchy.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
