# keyset_pagination（SQL）

ID: d69e2899-698e-483f-b3c1-2617dba118c0
Revision: 1
Fingerprint: ae0fcb1d3da42a9ab37f48e36a95e1ff0d68cbe36e586475f4913109e74d70b1

## 用途
OFFSET を使わず深いページでも高速なキーセットページネーション。
- SQL で OFFSET を使わず深いページでも高速なキーセットページネーション必要があるとき。
- OFFSET を使わず深いページでも高速なキーセットページネーション。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- SQL の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- keyset_pagination.sql

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル keyset_pagination.sql を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/sql/keyset_pagination.sql",
    "commit": null,
    "sha256": "14750245b949e8fbe9e1397b145f450c2c2941b7155e429cd30a3024bdbfe5d0",
    "modified": false
  },
  "provenance": [
    {
      "file": "keyset_pagination.sql",
      "path": "scripts/catalog/lang-library/sql/keyset_pagination.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
