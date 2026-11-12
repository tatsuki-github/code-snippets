# slugify（Python）

ID: 6e3b9a24-f6aa-41c3-9513-b6b1bbe7b35e
Revision: 2
Fingerprint: 941be7120283546d7a5509004cfa20529912bf78d64af1d7e4584b8b8d0ea9b1

## 用途
文字列を URL・ファイル名向けスラッグへ変換する（Unicode 保持にも対応）。
- Python で 文字列を URL・ファイル名向けスラッグへ変換する（Unicode 保持にも対応）必要があるとき。
- 文字列を URL・ファイル名向けスラッグへ変換する（Unicode 保持にも対応）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- re: 対応バージョン未確認 (builtin) 標準ライブラリ。
- unicodedata: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Python の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- slugify.py

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル slugify.py を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/python/slugify.py",
    "commit": null,
    "sha256": "5ce790d525681ab4053b32036df6b63e7492cbeef3aa84300b142e8a453f2184",
    "modified": false
  },
  "provenance": [
    {
      "file": "slugify.py",
      "path": "scripts/catalog/lang-library/python/slugify.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
