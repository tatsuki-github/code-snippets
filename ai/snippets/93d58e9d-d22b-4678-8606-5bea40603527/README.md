# daily_reports

ID: 93d58e9d-d22b-4678-8606-5bea40603527
Revision: 1
Fingerprint: 2a048efc4b3ec2a6245347185507e907e9536ed979826a34264a571383789b5c

## 用途
ISO 週の月曜から、through（既定: その週の金曜）までの日付一覧。
- daily_reports.py の処理を他プロジェクトで再利用するとき。
- ISO 週の月曜から、through（既定: その週の金曜）までの日付一覧。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- re: 対応バージョン未確認 (runtime) 元コードに依存。
- datetime: 対応バージョン未確認 (runtime) 元コードに依存。
- pathlib: 対応バージョン未確認 (runtime) 元コードに依存。
- typing: 対応バージョン未確認 (runtime) 元コードに依存。
- yaml: 対応バージョン未確認 (runtime) 元コードに依存。
- win_mtg.models: 対応バージョン未確認 (runtime) 元コードに依存。
- dataclasses: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- daily_reports.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル daily_reports.py を配置し、import/パスを調整する。
3. example.py を参考に呼び出す。

## 使用例
- example.py

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "knowledge/scripts/win_mtg/daily_reports.py",
    "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
    "sha256": "1ce198b7b42a0874084f4758b4a8658bf938dee160a412c39586e56307cee1ca",
    "modified": false,
    "scannedFrom": "knowledge/scripts/win_mtg/daily_reports.py"
  },
  "provenance": [
    {
      "file": "daily_reports.py",
      "path": "knowledge/scripts/win_mtg/daily_reports.py",
      "commit": "349248e85c7a738b23ba509b3fad7524c9a60118",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
