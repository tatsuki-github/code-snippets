# category_performance

ID: 4254a572-6073-4872-9d29-047600adeaac
Revision: 1
Fingerprint: 4ef77ddf2fdc48838b984514b6725c04abae1df06d572c447350cbeee72e6bf1

## 用途
記録の種目・タイムから中学生カテゴリーを断定除外するルール。
- category_performance.py の処理を他プロジェクトで再利用するとき。
- 記録の種目・タイムから中学生カテゴリーを断定除外するルール。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (runtime) 元コードに依存。
- typing: 対応バージョン未確認 (runtime) 元コードに依存。
- pipeline.sb_updater: 対応バージョン未確認 (runtime) 元コードに依存。
- lib.race_metadata: 対応バージョン未確認 (runtime) 元コードに依存。
- Python 3 系で実行できることを確認する。

## 配置する実装
- category_performance.py

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル category_performance.py を配置し、import/パスを調整する。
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
    "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/category_performance.py",
    "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
    "sha256": "d9d1bc20a09bc9d5e6366e418b227a333a036d4d6863dabeb1117a4e9b6fbfaa",
    "modified": false,
    "scannedFrom": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/category_performance.py"
  },
  "provenance": [
    {
      "file": "category_performance.py",
      "path": "Desktop/t-tsuchiyama/ランニング/熊日駅伝/SBデータベース/lib/category_performance.py",
      "commit": "13a024350c5dc82eb4e86b1a8f8edd7251ad27c4",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
