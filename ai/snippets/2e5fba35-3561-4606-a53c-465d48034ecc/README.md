# json_logging（Python）

ID: 2e5fba35-3561-4606-a53c-465d48034ecc
Revision: 1
Fingerprint: 2df1640a7e746a208a712646c947204ba347ba20f8db9cf6d681a3a66bac5ba5

## 用途
構造化ログ（1 行 1 JSON・日本語はそのまま・extra の項目・password や token などの伏せ字・contextvars のリクエスト ID）。
- Python で 構造化ログ（1 行 1 JSON・日本語はそのまま・extra の項目・password や token などの伏せ字・contextvars のリクエスト ID）必要があるとき。
- 構造化ログ（1 行 1 JSON・日本語はそのまま・extra の項目・password や token などの伏せ字・contextvars のリクエスト ID）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) 標準ライブラリ。
- contextvars: 対応バージョン未確認 (builtin) 標準ライブラリ。
- json: 対応バージョン未確認 (builtin) 標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) 標準ライブラリ。
- sys: 対応バージョン未確認 (builtin) 標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Python の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- json_logging.py

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル json_logging.py を配置し、名前空間・パッケージ名を調整する。
3. example.py を参考に呼び出す（python3 example.py）。

## 使用例
- example.py

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- Python 3.13 で example を実行して確認済み。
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
    "path": "scripts/catalog/lang-library/python/json_logging.py",
    "commit": null,
    "sha256": "ecea469ad7145257275e5ee1117d50fe95f763b5808c62ed9cd478f75cf6c59f",
    "modified": false
  },
  "provenance": [
    {
      "file": "json_logging.py",
      "path": "scripts/catalog/lang-library/python/json_logging.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
