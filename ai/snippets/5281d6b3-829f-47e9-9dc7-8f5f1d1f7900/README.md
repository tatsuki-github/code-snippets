# require_cmd（Shell）

ID: 5281d6b3-829f-47e9-9dc7-8f5f1d1f7900
Revision: 1
Fingerprint: e9bd86e7594713eae2098b9ef12ee4b3f6307cb21ac5439ab0586f5ea0432637

## 用途
必要なコマンドの存在を一括確認する関数。
- Shell で 必要なコマンドの存在を一括確認する関数必要があるとき。
- 必要なコマンドの存在を一括確認する関数。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: node; SSR: compatible

- Shell の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- require_cmd.sh

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル require_cmd.sh を配置し、名前空間・パッケージ名を調整する。
3. example.sh を参考に呼び出す（bash example.sh）。

## 使用例
- example.sh

## 調整できる箇所
- 名前・パッケージ・コーディング規約を対象プロジェクトに合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- bash 5 で構文確認と example の実行を確認済み。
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
    "path": "scripts/catalog/lang-library/shell/require_cmd.sh",
    "commit": null,
    "sha256": "5086de4af5c5998c37df2112b8fd373751431309c76dd6594f34ab2986de50f1",
    "modified": false
  },
  "provenance": [
    {
      "file": "require_cmd.sh",
      "path": "scripts/catalog/lang-library/shell/require_cmd.sh",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
