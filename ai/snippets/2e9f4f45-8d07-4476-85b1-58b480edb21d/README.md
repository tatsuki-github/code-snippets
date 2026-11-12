# deep_symbolize（Ruby）

ID: 2e9f4f45-8d07-4476-85b1-58b480edb21d
Revision: 1
Fingerprint: 75bbd093eae30c612e065ee471204b29858fa131973a476aaf74280ae90fa5eb

## 用途
ネストした Hash / Array のキーを再帰的にシンボル化・文字列化する。
- Ruby で ネストした Hash / Array のキーを再帰的にシンボル化・文字列化する必要があるとき。
- ネストした Hash / Array のキーを再帰的にシンボル化・文字列化する。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- Ruby の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- deep_symbolize.rb

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル deep_symbolize.rb を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/ruby/deep_symbolize.rb",
    "commit": null,
    "sha256": "a9ad4b5257179dc90d3facf0e0cf32ba15ff45d41f5014ac76595774cc71ac67",
    "modified": false
  },
  "provenance": [
    {
      "file": "deep_symbolize.rb",
      "path": "scripts/catalog/lang-library/ruby/deep_symbolize.rb",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
