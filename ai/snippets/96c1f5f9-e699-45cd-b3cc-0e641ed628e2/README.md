# JsonResponseStreamer

ID: 96c1f5f9-e699-45cd-b3cc-0e641ed628e2
Revision: 1
Fingerprint: 15f204cff0e612639bb8eb99094da321fa99c33d27100da4929e93e25a125ada

## 用途
JsonResponseStreamer - Streams the "response" field from JSON as tokens arrive
- JsonResponseStreamer.ts の処理を他プロジェクトで再利用するとき。
- JsonResponseStreamer - Streams the "response" field from JSON as tokens arrive

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- JsonResponseStreamer.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル JsonResponseStreamer.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-studio/backend/src/agent/utils/JsonResponseStreamer.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "ad4d63406c3e232ff5e7bb22fa4575e71c4304268d1a8dd2741f755a0291ab5a",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-studio/backend/src/agent/utils/JsonResponseStreamer.ts"
  },
  "provenance": [
    {
      "file": "JsonResponseStreamer.ts",
      "path": "narekomu-ai-agent-studio/backend/src/agent/utils/JsonResponseStreamer.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
