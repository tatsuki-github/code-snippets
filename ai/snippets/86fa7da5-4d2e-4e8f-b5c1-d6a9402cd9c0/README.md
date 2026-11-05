# source_parser

ID: 86fa7da5-4d2e-4e8f-b5c1-d6a9402cd9c0
Revision: 1
Fingerprint: d86045e0f49f2ef5b83d02aa6e0ad73affb8700497eb3a590b8ce546ed6abdf3

## 用途
SOURCE.md のパース。
- source_parser.py の処理を他プロジェクトで再利用するとき。
- SOURCE.md のパース。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- re: 対応バージョン未確認 (runtime) 元コードに依存。
- knowledge_audio.models: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- source_parser.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル source_parser.py を配置し、import/パスを調整する。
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
    "path": "Desktop/t-tsuchiyama/ランニング/専門知識音声/pipeline/src/knowledge_audio/source_parser.py",
    "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
    "sha256": "dbedda7caa46d8cd58403fdd70f7dabaec3048761b4f87d4b37105c13dbc81d1",
    "modified": false,
    "scannedFrom": "Desktop/t-tsuchiyama/ランニング/専門知識音声/pipeline/src/knowledge_audio/source_parser.py"
  },
  "provenance": [
    {
      "file": "source_parser.py",
      "path": "Desktop/t-tsuchiyama/ランニング/専門知識音声/pipeline/src/knowledge_audio/source_parser.py",
      "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
