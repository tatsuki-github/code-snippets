# jstCalendar（narekomu-ai-chatbot-functions）

ID: 9838abf6-55fc-4a8f-8d6e-9a655015ac0e
Revision: 1
Fingerprint: 162e8b46cb13fd730f8a6a5006033f14ed6fed584734a395e2c6f1af069a8249

## 用途
Asia/Tokyo (+9) calendar helpers for billing month buckets.
- jstCalendar.ts の処理を他プロジェクトで再利用するとき。
- Asia/Tokyo (+9) calendar helpers for billing month buckets.

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- jstCalendar.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル jstCalendar.ts を配置し、import/パスを調整する。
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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot-functions/src/utils/jstCalendar.ts",
    "commit": "982a9016552750264f3265538d14071529d74eec",
    "sha256": "090ee685c83124d298e3442ce147a6955b3bd3a47722a3b4331321064707ddc5",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot-functions/src/utils/jstCalendar.ts"
  },
  "provenance": [
    {
      "file": "jstCalendar.ts",
      "path": "narekomu-ai-chatbot-functions/src/utils/jstCalendar.ts",
      "commit": "982a9016552750264f3265538d14071529d74eec",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
