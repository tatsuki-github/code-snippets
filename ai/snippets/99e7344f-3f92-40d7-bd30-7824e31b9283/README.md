# async_limit（Python）

ID: 99e7344f-3f92-40d7-bd30-7824e31b9283
Revision: 1
Fingerprint: 8397421b25958ce7b7fc61144ca06e4ebaea3c2d2d52033827529e7cd4b3d520

## 用途
asyncio の同時実行数の制限つき一括実行（セマフォ・1 回ごとのタイムアウト・指数バックオフの再試行・入力順の結果・失敗時の残りのキャンセル）。
- Python で asyncio の同時実行数の制限つき一括実行（セマフォ・1 回ごとのタイムアウト・指数バックオフの再試行・入力順の結果・失敗時の残りのキャンセル）必要があるとき。
- asyncio の同時実行数の制限つき一括実行（セマフォ・1 回ごとのタイムアウト・指数バックオフの再試行・入力順の結果・失敗時の残りのキャンセル）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) 標準ライブラリ。
- asyncio: 対応バージョン未確認 (builtin) 標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) 標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Python の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- async_limit.py

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル async_limit.py を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/python/async_limit.py",
    "commit": null,
    "sha256": "0f7425d296644c2613d133c60a44e7134b857ffc9bf519da88b655742fbeae01",
    "modified": false
  },
  "provenance": [
    {
      "file": "async_limit.py",
      "path": "scripts/catalog/lang-library/python/async_limit.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
