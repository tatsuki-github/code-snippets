# slugify（Go）

ID: 66f05dc8-6ea2-4719-a32e-94e1267ef0b8
Revision: 2
Fingerprint: 4a276a34623b1995f89341220097a40b93bba02b94221fdcc634bc7c78e27fe0

## 用途
文字列を URL 向けスラッグへ変換する（Unicode 文字を保持）。
- Go で 文字列を URL 向けスラッグへ変換する（Unicode 文字を保持）必要があるとき。
- 文字列を URL 向けスラッグへ変換する（Unicode 文字を保持）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- strings: 対応バージョン未確認 (builtin) 標準ライブラリ。
- unicode: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Go の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- slugify.go

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル slugify.go を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/go/slugify.go",
    "commit": null,
    "sha256": "d1d8aefe199f0b5337505b269349198581ac86454365c0f05b68db6c82e1b0b3",
    "modified": false
  },
  "provenance": [
    {
      "file": "slugify.go",
      "path": "scripts/catalog/lang-library/go/slugify.go",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
