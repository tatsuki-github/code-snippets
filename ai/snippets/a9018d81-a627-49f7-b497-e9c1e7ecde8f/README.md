# retry_with_backoff（Ruby）

ID: a9018d81-a627-49f7-b497-e9c1e7ecde8f
Revision: 1
Fingerprint: bd4138e703796e52c39173de48853fbe8802163eb3f337842e3fc6bc466b7ee7

## 用途
指数バックオフとジッターで再試行するモジュール。
- Ruby で 指数バックオフとジッターで再試行するモジュール必要があるとき。
- 指数バックオフとジッターで再試行するモジュール。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- Ruby の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- retry_with_backoff.rb

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル retry_with_backoff.rb を配置し、名前空間・パッケージ名を調整する。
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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/ruby/retry_with_backoff.rb",
    "commit": null,
    "sha256": "8e70b1c45391859cb117a72294d1f4a282d227a6dbdb5773ba6c811608fd4aa4",
    "modified": false
  },
  "provenance": [
    {
      "file": "retry_with_backoff.rb",
      "path": "scripts/catalog/lang-library/ruby/retry_with_backoff.rb",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
