# school_aliases

ID: 26c412cd-9291-4fae-9660-d1c40a44870c
Revision: 1
Fingerprint: c44c26053f65c4ee322b5819f5e4b1094b183c71b67c4ca2016c55f75b987ffa

## 用途
School name normalization for Aragyoku ekiden transcripts.
- school_aliases.py の処理を他プロジェクトで再利用するとき。
- School name normalization for Aragyoku ekiden transcripts.

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- unicodedata: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- school_aliases.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル school_aliases.py を配置し、import/パスを調整する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/INBOX/input/aragyoku/lib/school_aliases.py",
    "commit": "ff75d8c1e077a39de0a66300334d519d723d1198",
    "sha256": "11e7d51cbfbd8c6c733a7bb98410d76f5e692f01cd2709e4337c4c7bd24c9493",
    "modified": false,
    "scannedFrom": "Desktop/INBOX/input/aragyoku/lib/school_aliases.py"
  },
  "provenance": [
    {
      "file": "school_aliases.py",
      "path": "Desktop/INBOX/input/aragyoku/lib/school_aliases.py",
      "commit": "ff75d8c1e077a39de0a66300334d519d723d1198",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
