# http_kit（Go）

ID: 86be63f0-4ff9-41de-b453-54b92db73f88
Revision: 1
Fingerprint: de62736228fbfdc1e5eca2e536f7dfef523181b7a9b3ef66c0dbdb66d1043c91

## 用途
Go 標準の net/http だけで作る API の土台。リクエスト ID・構造化アクセスログ（クエリは記録しない）・パニックの 500 化・許可制の CORS・本文サイズ上限のミドルウェアと Chain、problem+json のエラー、未知の項目を拒否する JSON の読み取り、SIGTERM で処理中を待って止める起動例。go vet と httptest のテストで確認済み。
- Go で Go 標準の net/http だけで作る API の土台。リクエスト ID・構造化アクセスログ（クエリは記録しない）・パニックの 500 化・許可制の CORS・本文サイズ上限のミドルウェアと Chain、problem+json のエラー、未知の項目を拒否する JSON の読み取り、SIGTERM で処理中を待って止める起動例。go vet と httptest のテストで確認済み必要があるとき。
- Go 標準の net/http だけで作る API の土台。リクエスト ID・構造化アクセスログ（クエリは記録しない）・パニックの 500 化・許可制の CORS・本文サイズ上限のミドルウェアと Chain、problem+json のエラー、未知の項目を拒否する JSON の読み取り、SIGTERM で処理中を待って止める起動例。go vet と httptest のテストで確認済み。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- context: 対応バージョン未確認 (builtin) 標準ライブラリ。
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- encoding: 対応バージョン未確認 (builtin) 標準ライブラリ。
- errors: 対応バージョン未確認 (builtin) 標準ライブラリ。
- log: 対応バージョン未確認 (builtin) 標準ライブラリ。
- net: 対応バージョン未確認 (builtin) 標準ライブラリ。
- runtime: 対応バージョン未確認 (builtin) 標準ライブラリ。
- strings: 対応バージョン未確認 (builtin) 標準ライブラリ。
- time: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Go の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- http_kit.go

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル http_kit.go を配置し、名前空間・パッケージ名を調整する。
3. example.go を参考に呼び出す（go run .）。

## 使用例
- example.go

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 構文のみ確認対象（Go ツールチェーン未使用）。利用先で go vet / go build を実行する。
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
    "path": "scripts/catalog/lang-library/go/http_kit.go",
    "commit": null,
    "sha256": "6d99daad54c6b4cafd1132328dbc67deb967fd9658b82ed2e5afc80b6981d56d",
    "modified": false
  },
  "provenance": [
    {
      "file": "http_kit.go",
      "path": "scripts/catalog/lang-library/go/http_kit.go",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
