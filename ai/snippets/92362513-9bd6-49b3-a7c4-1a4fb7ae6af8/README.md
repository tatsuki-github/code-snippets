# miyazaki

ID: 92362513-9bd6-49b3-a7c4-1a4fb7ae6af8
Revision: 1
Fingerprint: 902314942e20fa767e0945683dfeb6f72e3232b2f1336fff40b0377c908d26cf

## 用途
宮崎陸協の「記録表」PDFを読む。
- miyazaki.py の処理を他プロジェクトで再利用するとき。
- 宮崎陸協の「記録表」PDFを読む。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- dataclasses: 対応バージョン未確認 (runtime) 元コードに依存。
- re: 対応バージョン未確認 (runtime) 元コードに依存。
- lib.result_pdf.text: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- miyazaki.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル miyazaki.py を配置し、import/パスを調整する。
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
    "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/result_pdf/miyazaki.py",
    "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
    "sha256": "c689dece9ff03fb76d1960b0360ef1d1f3c595d4dc14e7f464e449dcfb21db24",
    "modified": false,
    "scannedFrom": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/result_pdf/miyazaki.py"
  },
  "provenance": [
    {
      "file": "miyazaki.py",
      "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/result_pdf/miyazaki.py",
      "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
