# slugify（Kotlin）

ID: 99a51510-1634-4110-9246-ba6ff978b5ae
Revision: 1
Fingerprint: 6d9393da84e3635f8ae6c947df6b5ed88e66ac602be290baf85c546c3e6c58e7

## 用途
String 拡張関数としてのスラッグ変換。
- Kotlin で String 拡張関数としてのスラッグ変換必要があるとき。
- String 拡張関数としてのスラッグ変換。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- java.text.Normalizer: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Kotlin の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- slugify.kt

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル slugify.kt を配置し、名前空間・パッケージ名を調整する。
3. example.kt を参考に呼び出す（kotlinc *.kt -include-runtime -d app.jar && java -jar app.jar）。

## 使用例
- example.kt

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 未コンパイル（Kotlin コンパイラ未使用）。利用先でビルドを実行する。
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
    "path": "scripts/catalog/lang-library/kotlin/slugify.kt",
    "commit": null,
    "sha256": "0d60b76747f4fdbc319dbde482318820001cc10c90cf6712c1643e02e9b73286",
    "modified": false
  },
  "provenance": [
    {
      "file": "slugify.kt",
      "path": "scripts/catalog/lang-library/kotlin/slugify.kt",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
