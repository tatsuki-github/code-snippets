# slugify（Ruby）

ID: 25c049e4-2901-4a67-b893-17fba4c3cc6a
Revision: 1
Fingerprint: 65926219f006e81c94d0c5e8d3dc2c91ec15a86495363b754b9c5a4e91ec930e

## 用途
文字列を URL 向けスラッグへ変換する（アクセント除去）。
- Ruby で 文字列を URL 向けスラッグへ変換する（アクセント除去）必要があるとき。
- 文字列を URL 向けスラッグへ変換する（アクセント除去）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- Ruby の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- slugify.rb

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル slugify.rb を配置し、名前空間・パッケージ名を調整する。
3. example.rb を参考に呼び出す（ruby example.rb）。

## 使用例
- example.rb

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- Ruby 2.6 で構文確認と example の実行を確認済み。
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
    "path": "scripts/catalog/lang-library/ruby/slugify.rb",
    "commit": null,
    "sha256": "b3753bfeab8a465d526a4278f8ba68aa2bfede838cc4e628fb457c51fae586f3",
    "modified": false
  },
  "provenance": [
    {
      "file": "slugify.rb",
      "path": "scripts/catalog/lang-library/ruby/slugify.rb",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
