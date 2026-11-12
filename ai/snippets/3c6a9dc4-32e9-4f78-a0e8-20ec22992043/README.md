# soft_delete（SQL）

ID: 3c6a9dc4-32e9-4f78-a0e8-20ec22992043
Revision: 1
Fingerprint: b86f32cfdb1ad896bda4c3c2eeba1a043afc6be1df92562b049ff7f9873725fd

## 用途
論理削除・部分ユニーク制約・削除済み除外ビューのパターン。
- SQL で 論理削除・部分ユニーク制約・削除済み除外ビューのパターン必要があるとき。
- 論理削除・部分ユニーク制約・削除済み除外ビューのパターン。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- SQL の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- soft_delete.sql

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル soft_delete.sql を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/sql/soft_delete.sql",
    "commit": null,
    "sha256": "e14ad5b2b30ec59cc0fd2e79d3d638489aa2e7d5a7a8bd9ba8664808a562d3aa",
    "modified": false
  },
  "provenance": [
    {
      "file": "soft_delete.sql",
      "path": "scripts/catalog/lang-library/sql/soft_delete.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
