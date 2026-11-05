# Slugifier（C#）

ID: 2d1c6939-c770-488f-a077-8d05f66d8549
Revision: 1
Fingerprint: cf035698750247da9356e0454f215211c7edfa6cd9ef0865d08fbd8d95a86909

## 用途
文字列を URL 向けスラッグへ変換する（アクセント除去）。
- C# で 文字列を URL 向けスラッグへ変換する（アクセント除去）必要があるとき。
- 文字列を URL 向けスラッグへ変換する（アクセント除去）。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- C# の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- Slugify.cs

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル Slugify.cs を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/csharp/Slugify.cs",
    "commit": null,
    "sha256": "658de00eedba46ba36eb16db846533b153975498622fee43b65b56d803a0612a",
    "modified": false
  },
  "provenance": [
    {
      "file": "Slugify.cs",
      "path": "scripts/catalog/lang-library/csharp/Slugify.cs",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
