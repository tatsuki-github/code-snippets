# Retry（Java）

ID: dbcc075f-4816-48b9-bd01-a2b3feb727af
Revision: 1
Fingerprint: 805ce12e69995b9ee0930f07373ed9b150ed44dd327d2058012a61a020adede3

## 用途
指数バックオフとジッターで Callable を再試行する。
- Java で 指数バックオフとジッターで Callable を再試行する必要があるとき。
- 指数バックオフとジッターで Callable を再試行する。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible
- java.time.Duration;: 対応バージョン未確認 (builtin) 標準ライブラリ。
- java.util.concurrent.Callable;: 対応バージョン未確認 (builtin) 標準ライブラリ。
- java.util.concurrent.ThreadLocalRandom;: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Java の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- Retry.java

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル Retry.java を配置し、名前空間・パッケージ名を調整する。
3. Example.java を参考に呼び出す（javac *.java && java Example）。

## 使用例
- Example.java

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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/lang-library/java/Retry.java",
    "commit": null,
    "sha256": "77e2aad29ee6b08c38d75adb3d7457f1ebd0b9c95008c74fdbeb23ce88e646bf",
    "modified": false
  },
  "provenance": [
    {
      "file": "Retry.java",
      "path": "scripts/catalog/lang-library/java/Retry.java",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
