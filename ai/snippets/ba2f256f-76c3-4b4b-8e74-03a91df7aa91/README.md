# retry_backoff（Python）

ID: ba2f256f-76c3-4b4b-8e74-03a91df7aa91
Revision: 1
Fingerprint: 07153d7358fe7c8d89b51fe64aa461f4be08b86fc91a5578413a65a0d917df7f

## 用途
指数バックオフとジッターで再試行するデコレーター。
- Python で 指数バックオフとジッターで再試行するデコレーター必要があるとき。
- 指数バックオフとジッターで再試行するデコレーター。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) 標準ライブラリ。
- functools: 対応バージョン未確認 (builtin) 標準ライブラリ。
- random: 対応バージョン未確認 (builtin) 標準ライブラリ。
- time: 対応バージョン未確認 (builtin) 標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Python の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- retry_backoff.py

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル retry_backoff.py を配置し、名前空間・パッケージ名を調整する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/python/retry_backoff.py",
    "commit": null,
    "sha256": "e8e75542800d5c7399e0a50a476ed9a612879b0c4818f4ad94a5352bca08e5fd",
    "modified": false
  },
  "provenance": [
    {
      "file": "retry_backoff.py",
      "path": "scripts/catalog/lang-library/python/retry_backoff.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
