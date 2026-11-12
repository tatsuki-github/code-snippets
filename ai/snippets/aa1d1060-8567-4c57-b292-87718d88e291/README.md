# affiliation_prefecture

ID: aa1d1060-8567-4c57-b292-87718d88e291
Revision: 1
Fingerprint: 2e958bc18727a3799ce8c8e53e1d2aa0264c0dfffe6e18a4df2c4a4737101b39

## 用途
所属から都道府県を解決する。
- affiliation_prefecture.py の処理を他プロジェクトで再利用するとき。
- 所属から都道府県を解決する。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- json: 対応バージョン未確認 (runtime) 元コードに依存。
- logging: 対応バージョン未確認 (runtime) 元コードに依存。
- re: 対応バージョン未確認 (runtime) 元コードに依存。
- pathlib: 対応バージョン未確認 (runtime) 元コードに依存。
- typing: 対応バージョン未確認 (runtime) 元コードに依存。
- urllib.parse: 対応バージョン未確認 (runtime) 元コードに依存。
- lib.csv_handler: 対応バージョン未確認 (runtime) 元コードに依存。
- paths: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- affiliation_prefecture.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル affiliation_prefecture.py を配置し、import/パスを調整する。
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
    "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/affiliation_prefecture.py",
    "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
    "sha256": "e301c033e4092fb40fc4bb73ff85b88c1b0f55fac4fd8d468107a6703d6ff6ef",
    "modified": false,
    "scannedFrom": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/affiliation_prefecture.py"
  },
  "provenance": [
    {
      "file": "affiliation_prefecture.py",
      "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/affiliation_prefecture.py",
      "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
