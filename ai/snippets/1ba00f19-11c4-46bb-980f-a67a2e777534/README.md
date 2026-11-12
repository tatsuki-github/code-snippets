# retry（Kotlin）

ID: 1ba00f19-11c4-46bb-980f-a67a2e777534
Revision: 1
Fingerprint: 9b3e94aec8d056b106571d5aa9a9b175fff7305389c7644e7d2546711067150d

## 用途
再試行可否の判定付き指数バックオフ関数。
- Kotlin で 再試行可否の判定付き指数バックオフ関数必要があるとき。
- 再試行可否の判定付き指数バックオフ関数。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- kotlin.math.min: 対応バージョン未確認 (builtin) 標準ライブラリ。
- kotlin.random.Random: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Kotlin の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- retry.kt

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル retry.kt を配置し、名前空間・パッケージ名を調整する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/kotlin/retry.kt",
    "commit": null,
    "sha256": "a29f5fc32ad013d92662ab4ded0b07d571658e80734642e9a5f742124b67e626",
    "modified": false
  },
  "provenance": [
    {
      "file": "retry.kt",
      "path": "scripts/catalog/lang-library/kotlin/retry.kt",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
