# token_bucket（Go）

ID: 1efd344c-5d29-44ad-8491-ce4fbbb8533a
Revision: 2
Fingerprint: 3b36935ca942dfb56569200b78ff8218f324616ad94a830a7d3e7754379d8cd6

## 用途
goroutine セーフなトークンバケット方式のレートリミッター。
- Go で goroutine セーフなトークンバケット方式のレートリミッター必要があるとき。
- goroutine セーフなトークンバケット方式のレートリミッター。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- sync: 対応バージョン未確認 (builtin) 標準ライブラリ。
- time: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Go の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- token_bucket.go

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル token_bucket.go を配置し、名前空間・パッケージ名を調整する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/go/token_bucket.go",
    "commit": null,
    "sha256": "25733fc5614a18af303ae1ad42670e454fc4a6bab8aca7c1f25e615d55971317",
    "modified": false
  },
  "provenance": [
    {
      "file": "token_bucket.go",
      "path": "scripts/catalog/lang-library/go/token_bucket.go",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
