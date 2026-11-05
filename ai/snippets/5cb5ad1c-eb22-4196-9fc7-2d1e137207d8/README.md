# yaml_io

ID: 5cb5ad1c-eb22-4196-9fc7-2d1e137207d8
Revision: 1
Fingerprint: 8550a49762044c5c0ab24beee0d969dd7e48cef7356c20d361eb1aded4836da7

## 用途
Shared YAML event read/write utilities.
- yaml_io.py の処理を他プロジェクトで再利用するとき。
- Shared YAML event read/write utilities.

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- re: 対応バージョン未確認 (runtime) 元コードに依存。
- pathlib: 対応バージョン未確認 (runtime) 元コードに依存。
- typing: 対応バージョン未確認 (runtime) 元コードに依存。
- yaml: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- yaml_io.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル yaml_io.py を配置し、import/パスを調整する。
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
    "path": "knowledge/scripts/yaml_io.py",
    "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
    "sha256": "663aacc3afbfb4ee00a7eb83979bb41dba1a6a57e04b753b5183375876f90806",
    "modified": false,
    "scannedFrom": "knowledge/scripts/yaml_io.py"
  },
  "provenance": [
    {
      "file": "yaml_io.py",
      "path": "knowledge/scripts/yaml_io.py",
      "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
