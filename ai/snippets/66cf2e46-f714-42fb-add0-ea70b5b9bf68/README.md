# inline_description_files

ID: 66cf2e46-f714-42fb-add0-ea70b5b9bf68
Revision: 1
Fingerprint: 065c863fb466dbb5bb84c50c52abfa74674b6872b91bd6fcbabda75602e4a8c3

## 用途
カレンダー予定の description_file を description に取り込み、元メモを削除する。
- inline_description_files.py の処理を他プロジェクトで再利用するとき。
- カレンダー予定の description_file を description に取り込み、元メモを削除する。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- argparse: 対応バージョン未確認 (runtime) 元コードに依存。
- sys: 対応バージョン未確認 (runtime) 元コードに依存。
- pathlib: 対応バージョン未確認 (runtime) 元コードに依存。
- typing: 対応バージョン未確認 (runtime) 元コードに依存。
- yaml_io: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- inline_description_files.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル inline_description_files.py を配置し、import/パスを調整する。
3. example.py を参考に呼び出す。

## 使用例
- example.py

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "knowledge/scripts/inline_description_files.py",
    "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
    "sha256": "991f7968f9a3f720b7f5112b50ebc79f34989835e9146cabb107d057d444256f",
    "modified": false,
    "scannedFrom": "knowledge/scripts/inline_description_files.py"
  },
  "provenance": [
    {
      "file": "inline_description_files.py",
      "path": "knowledge/scripts/inline_description_files.py",
      "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
