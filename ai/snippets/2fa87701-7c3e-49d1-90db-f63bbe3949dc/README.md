# retry（Shell）

ID: 2fa87701-7c3e-49d1-90db-f63bbe3949dc
Revision: 3
Fingerprint: 4a6de81015df07d7038a74b66e337a9bf365007e1633fc32e4e9575cbda35855

## 用途
指数バックオフでコマンドを再試行する bash 関数。
- Shell で 指数バックオフでコマンドを再試行する bash 関数必要があるとき。
- 指数バックオフでコマンドを再試行する bash 関数。

## 適さない場面
- ライブラリ・フレームワークの標準機能で足りる場合の置き換え

## 環境と依存
Runtime: node; SSR: compatible

- Shell の実行環境があること。
- 外部ライブラリは不要（標準ライブラリのみ）。

## 配置する実装
- retry.sh

## 導入手順
1. 対象プロジェクトの言語バージョンと規約を確認する。
2. 実装ファイル retry.sh を配置し、名前空間・パッケージ名を調整する。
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
    "path": "scripts/catalog/lang-library/shell/retry.sh",
    "commit": null,
    "sha256": "7a06de320ce9a43213c2cf411c3b6c4055ca72fc1a9c54ce71f1f4a18ab5c0cd",
    "modified": false
  },
  "provenance": [
    {
      "file": "retry.sh",
      "path": "scripts/catalog/lang-library/shell/retry.sh",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
