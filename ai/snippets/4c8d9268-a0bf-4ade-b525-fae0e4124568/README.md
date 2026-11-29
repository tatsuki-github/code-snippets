# wareki（Python）

ID: 4c8d9268-a0bf-4ade-b525-fae0e4124568
Revision: 1
Fingerprint: 47287ebc2424f95991004cbef2fb73331bc322c0935995fb7cbb290c7246f70d

## 用途
和暦と西暦の相互変換（明治〜令和・元年・R8.4.1 形式・全角数字・元号の範囲外と存在しない日付の拒否）。
- Python で 和暦と西暦の相互変換（明治〜令和・元年・R8.4.1 形式・全角数字・元号の範囲外と存在しない日付の拒否）必要があるとき。
- 和暦と西暦の相互変換（明治〜令和・元年・R8.4.1 形式・全角数字・元号の範囲外と存在しない日付の拒否）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) 標準ライブラリ。
- re: 対応バージョン未確認 (builtin) 標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Python の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- wareki.py

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル wareki.py を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/python/wareki.py",
    "commit": null,
    "sha256": "4c911a7a707adf73fd3e8233d0c4cf99a9d678defdc6538583f34166a685e72d",
    "modified": false
  },
  "provenance": [
    {
      "file": "wareki.py",
      "path": "scripts/catalog/lang-library/python/wareki.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
