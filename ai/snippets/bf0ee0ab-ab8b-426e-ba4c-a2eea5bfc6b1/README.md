# token_bucket（Rust）

ID: bf0ee0ab-ab8b-426e-ba4c-a2eea5bfc6b1
Revision: 1
Fingerprint: d112885f51f08f12f50c588166f7e26e754e1ff74144ca9474b448b04f7bfb14

## 用途
トークンバケット方式のレートリミッター。
- Rust で トークンバケット方式のレートリミッター必要があるとき。
- トークンバケット方式のレートリミッター。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- Rust の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- token_bucket.rs

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル token_bucket.rs を配置し、名前空間・パッケージ名を調整する。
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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/rust/token_bucket.rs",
    "commit": null,
    "sha256": "554fdd915f17bbe3cba993eebb0e72e3d400e385fa94fa081fc20cbb046d80de",
    "modified": false
  },
  "provenance": [
    {
      "file": "token_bucket.rs",
      "path": "scripts/catalog/lang-library/rust/token_bucket.rs",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
