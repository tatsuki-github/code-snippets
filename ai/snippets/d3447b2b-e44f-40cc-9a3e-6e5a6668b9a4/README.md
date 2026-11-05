# single_table_diff

ID: d3447b2b-e44f-40cc-9a3e-6e5a6668b9a4
Revision: 1
Fingerprint: ac4a2c4a4d19aed4a42b039635089386a8b5d286c82928a62e324ae2795556c4

## 用途
single_table CSV の行差分（Notion 同期用）。
- single_table_diff.py の処理を他プロジェクトで再利用するとき。
- single_table CSV の行差分（Notion 同期用）。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- hashlib: 対応バージョン未確認 (runtime) 元コードに依存。
- json: 対応バージョン未確認 (runtime) 元コードに依存。
- re: 対応バージョン未確認 (runtime) 元コードに依存。
- dataclasses: 対応バージョン未確認 (runtime) 元コードに依存。
- pathlib: 対応バージョン未確認 (runtime) 元コードに依存。
- typing: 対応バージョン未確認 (runtime) 元コードに依存。
- pandas: 対応バージョン未確認 (runtime) 元コードに依存。
- pipeline.notion_sb_sync: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- single_table_diff.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル single_table_diff.py を配置し、import/パスを調整する。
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
    "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/single_table_diff.py",
    "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
    "sha256": "b4933254b5706e1921609d8bea7544de4dd2e6fd5dbf7efbd7f9e39dde91ad51",
    "modified": false,
    "scannedFrom": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/single_table_diff.py"
  },
  "provenance": [
    {
      "file": "single_table_diff.py",
      "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/single_table_diff.py",
      "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
