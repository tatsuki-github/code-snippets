# chunk（Go）

ID: 2f34c92e-bdbb-4275-975c-3330aebf0f2b
Revision: 1
Fingerprint: 8dad51dca94862b2f4a9fa365160224dfd9b9bb949aea88f76b09bb178d05769

## 用途
ジェネリックなスライス分割。
- Go で ジェネリックなスライス分割必要があるとき。
- ジェネリックなスライス分割。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- Go の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- chunk.go

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル chunk.go を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/go/chunk.go",
    "commit": null,
    "sha256": "bb6dd9effc676e45c28566e0d2cc9be9e0750210e8a84974907861c6038801e2",
    "modified": false
  },
  "provenance": [
    {
      "file": "chunk.go",
      "path": "scripts/catalog/lang-library/go/chunk.go",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
