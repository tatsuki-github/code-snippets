# atomic_file（Python）

ID: 6446e504-a36d-4e2e-8a6b-dbd5e9d8d4f1
Revision: 1
Fingerprint: 0306e12a62375062f2dba7a181a4fae64c57da134d363fc0a4544b61e5a0be1e

## 用途
ファイルの原子的な書き込み（一時ファイル → fsync → os.replace）と、ロックファイル方式の排他ロック（タイムアウト・古いロックの回収）。
- Python で ファイルの原子的な書き込み（一時ファイル → fsync → os.replace）と、ロックファイル方式の排他ロック（タイムアウト・古いロックの回収）必要があるとき。
- ファイルの原子的な書き込み（一時ファイル → fsync → os.replace）と、ロックファイル方式の排他ロック（タイムアウト・古いロックの回収）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) 標準ライブラリ。
- contextlib: 対応バージョン未確認 (builtin) 標準ライブラリ。
- os: 対応バージョン未確認 (builtin) 標準ライブラリ。
- tempfile: 対応バージョン未確認 (builtin) 標準ライブラリ。
- time: 対応バージョン未確認 (builtin) 標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) 標準ライブラリ。
- pathlib: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Python の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- atomic_file.py

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル atomic_file.py を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/python/atomic_file.py",
    "commit": null,
    "sha256": "e2d96d515b912322a8809f93b9c000690c65fe27ff1cbe12f0fc95c2641b9cf0",
    "modified": false
  },
  "provenance": [
    {
      "file": "atomic_file.py",
      "path": "scripts/catalog/lang-library/python/atomic_file.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
