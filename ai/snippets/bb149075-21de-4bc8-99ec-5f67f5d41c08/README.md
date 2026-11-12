# dailyChartYen

ID: bb149075-21de-4bc8-99ec-5f67f5d41c08
Revision: 1
Fingerprint: d4c28b372e7af0a3c88be12d5eef067a41efcac3fca4545a23e2c1e99c1218ab

## 用途
Format USD (or USD-equivalent) for daily cost chart axis/tooltips.
- dailyChartYen.ts の処理を他プロジェクトで再利用するとき。
- Format USD (or USD-equivalent) for daily cost chart axis/tooltips.

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- dailyChartYen.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル dailyChartYen.ts を配置し、import/パスを調整する。
3. Example.ts を参考に呼び出す。

## 使用例
- Example.ts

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
    "path": "narekomu-ai-console/frontend/src/utils/dailyChartYen.ts",
    "commit": "db7b7dd88ccd2341113885ea1e6a1ad54a4f4b8a",
    "sha256": "d4b3f762d33e3439c62db943b56bab10bd36d80c12c4ffba69580582d3b52af3",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-console/frontend/src/utils/dailyChartYen.ts"
  },
  "provenance": [
    {
      "file": "dailyChartYen.ts",
      "path": "narekomu-ai-console/frontend/src/utils/dailyChartYen.ts",
      "commit": "db7b7dd88ccd2341113885ea1e6a1ad54a4f4b8a",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
