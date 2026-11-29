# dedupe_keep_latest（SQL）

ID: b8c9f566-a933-4842-aca6-52b9dfc557f9
Revision: 1
Fingerprint: 449aedc96694e190be93eb8c8007de06b5c58d2954fd4227c687f4b28795bcfc

## 用途
重複行の整理（同じキーで最新の 1 行だけ残す・消える行を先に確認・トランザクション・再発防止のユニークインデックス）。
- SQL で 重複行の整理（同じキーで最新の 1 行だけ残す・消える行を先に確認・トランザクション・再発防止のユニークインデックス）必要があるとき。
- 重複行の整理（同じキーで最新の 1 行だけ残す・消える行を先に確認・トランザクション・再発防止のユニークインデックス）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- SQL の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- dedupe_keep_latest.sql

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル dedupe_keep_latest.sql を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/sql/dedupe_keep_latest.sql",
    "commit": null,
    "sha256": "27f93454961582485614358adc3df7bf03177067f01f73436e282788c93cfb9d",
    "modified": false
  },
  "provenance": [
    {
      "file": "dedupe_keep_latest.sql",
      "path": "scripts/catalog/lang-library/sql/dedupe_keep_latest.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
