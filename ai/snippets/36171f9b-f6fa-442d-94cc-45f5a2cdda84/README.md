# distances

ID: 36171f9b-f6fa-442d-94cc-45f5a2cdda84
Revision: 1
Fingerprint: 52f8a926d077251101847d0f21914d6c5b5e7d7c2980cec5c47154e349fb9ab9

## 用途
スタートリスト SB レポートの距離セット（800/1500/3000 固定 vs 1000m 追加）。
- distances.py の処理を他プロジェクトで再利用するとき。
- スタートリスト SB レポートの距離セット（800/1500/3000 固定 vs 1000m 追加）。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- typing: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- distances.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル distances.py を配置し、import/パスを調整する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/startlist_pdf/distances.py",
    "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
    "sha256": "ee8ca424f5847759ddaa10055ba05df56fdea823f48c90e9a27e8164b2f3ba85",
    "modified": false,
    "scannedFrom": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/startlist_pdf/distances.py"
  },
  "provenance": [
    {
      "file": "distances.py",
      "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/startlist_pdf/distances.py",
      "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
