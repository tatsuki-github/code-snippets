# ekiden

ID: 62e4d136-0516-4a81-ac95-4b43ffa72562
Revision: 1
Fingerprint: 8eae8c854aab6e9610af426ebcf7b939a504c2112a77134b52d5ec963375414a

## 用途
全区間結果PDF（1チーム3行: 氏名／通過順位・通過記録／区間順位・区間記録）を読む。
- ekiden.py の処理を他プロジェクトで再利用するとき。
- 全区間結果PDF（1チーム3行: 氏名／通過順位・通過記録／区間順位・区間記録）を読む。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- re: 対応バージョン未確認 (runtime) 元コードに依存。
- dataclasses: 対応バージョン未確認 (runtime) 元コードに依存。
- lib.result_pdf.text: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- ekiden.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル ekiden.py を配置し、import/パスを調整する。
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
    "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/result_pdf/ekiden.py",
    "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
    "sha256": "e1f3555134ae3305801c9e3b0dee517d131bb8033a49f1e4fa75cc8ab1c6ffe8",
    "modified": false,
    "scannedFrom": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/result_pdf/ekiden.py"
  },
  "provenance": [
    {
      "file": "ekiden.py",
      "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/result_pdf/ekiden.py",
      "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
