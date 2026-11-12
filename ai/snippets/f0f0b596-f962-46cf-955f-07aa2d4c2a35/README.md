# slugify（Rust）

ID: f0f0b596-f962-46cf-955f-07aa2d4c2a35
Revision: 1
Fingerprint: 00465eef470dc1d27c6aee01bdc4381b25214ad89a305e6f65a4687fbcc6f73f

## 用途
文字列を URL 向けスラッグへ変換する（Unicode 保持）。
- Rust で 文字列を URL 向けスラッグへ変換する（Unicode 保持）必要があるとき。
- 文字列を URL 向けスラッグへ変換する（Unicode 保持）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- Rust の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- slugify.rs

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル slugify.rs を配置し、名前空間・パッケージ名を調整する。
3. example.rs を参考に呼び出す（rustc example.rs && ./example）。

## 使用例
- example.rs

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 構文のみ確認対象（Rust ツールチェーン未使用）。利用先で cargo check を実行する。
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
    "path": "scripts/catalog/lang-library/rust/slugify.rs",
    "commit": null,
    "sha256": "7edb1636eda3c832deecb2984246fe475655af822f27d46f44fc26aa994269b2",
    "modified": false
  },
  "provenance": [
    {
      "file": "slugify.rs",
      "path": "scripts/catalog/lang-library/rust/slugify.rs",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
