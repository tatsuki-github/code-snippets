# TokenBucket（C#）

ID: 611d1a00-d03a-4efb-adf0-afb1b35c4e28
Revision: 1
Fingerprint: 9f095d8539c663659969fbf530f288cadffaed6070252f3d3a847854c6ff3ae6

## 用途
スレッドセーフなトークンバケット方式のレートリミッター。
- C# で スレッドセーフなトークンバケット方式のレートリミッター必要があるとき。
- スレッドセーフなトークンバケット方式のレートリミッター。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- C# の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- TokenBucket.cs

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル TokenBucket.cs を配置し、名前空間・パッケージ名を調整する。
3. Example.cs を参考に呼び出す（dotnet run（.NET 8 以上、トップレベルステートメント））。

## 使用例
- Example.cs

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 未コンパイル（.NET SDK 未使用）。利用先で dotnet build を実行する。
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
    "path": "scripts/catalog/lang-library/csharp/TokenBucket.cs",
    "commit": null,
    "sha256": "3d2fd253d9f32d4682bb497e61b8bd1e44c4dfcb1c50c4d61f2c9b256cb73e59",
    "modified": false
  },
  "provenance": [
    {
      "file": "TokenBucket.cs",
      "path": "scripts/catalog/lang-library/csharp/TokenBucket.cs",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
