# TokenBucket（Java）

ID: 603d23b9-1305-4061-a37e-5a80d11189cc
Revision: 1
Fingerprint: 54814e836e96fc4630c5b4c916408c6d58c0f8c3533b39cf36d99538c01930a6

## 用途
スレッドセーフなトークンバケット方式のレートリミッター。
- Java で スレッドセーフなトークンバケット方式のレートリミッター必要があるとき。
- スレッドセーフなトークンバケット方式のレートリミッター。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- Java の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- TokenBucket.java

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル TokenBucket.java を配置し、名前空間・パッケージ名を調整する。
3. ExampleTokenBucket.java を参考に呼び出す（javac *.java && java Example）。

## 使用例
- ExampleTokenBucket.java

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
    "path": "scripts/catalog/lang-library/java/TokenBucket.java",
    "commit": null,
    "sha256": "b8c8d2909ae058b715363f3587bf3829fb5abea5f0881efb83afbda1432aa355",
    "modified": false
  },
  "provenance": [
    {
      "file": "TokenBucket.java",
      "path": "scripts/catalog/lang-library/java/TokenBucket.java",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
