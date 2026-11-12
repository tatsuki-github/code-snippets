# Slugify（Java）

ID: 6960560b-fe7e-4cc0-ae26-259dcb9ff137
Revision: 1
Fingerprint: 9e166ea99aee822aab84625332cc64e939ffbff866ad7677b5b163ecae1d950f

## 用途
文字列を URL 向けスラッグへ変換する（アクセント除去）。
- Java で 文字列を URL 向けスラッグへ変換する（アクセント除去）必要があるとき。
- 文字列を URL 向けスラッグへ変換する（アクセント除去）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- java.text.Normalizer;: 対応バージョン未確認 (builtin) 標準ライブラリ。
- java.util.Locale;: 対応バージョン未確認 (builtin) 標準ライブラリ。
- java.util.regex.Pattern;: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Java の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- Slugify.java

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル Slugify.java を配置し、名前空間・パッケージ名を調整する。
3. ExampleSlugify.java を参考に呼び出す（javac *.java && java Example）。

## 使用例
- ExampleSlugify.java

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 未コンパイル（JDK 未使用）。利用先で javac を実行する。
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
    "path": "scripts/catalog/lang-library/java/Slugify.java",
    "commit": null,
    "sha256": "e9fb8f1dd3025cca8f871ce2a1e205948edb5d0d0ca2cdc8c6eaddcc8b9576e1",
    "modified": false
  },
  "provenance": [
    {
      "file": "Slugify.java",
      "path": "scripts/catalog/lang-library/java/Slugify.java",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
