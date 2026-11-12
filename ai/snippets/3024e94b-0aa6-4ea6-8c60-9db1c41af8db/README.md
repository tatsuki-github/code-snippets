# vectorSearchPresentation（narekomu-ai-chatbot-functions）

ID: 3024e94b-0aa6-4ea6-8c60-9db1c41af8db
Revision: 1
Fingerprint: d6da611e90d21f86cec780db2e593461096258faca00756fe52dacca87014eec

## 用途
ベクトル検索APIの表示用整形（プロンプト本文・参考文献行・Blobパス）
- vectorSearchPresentation.ts の処理を他プロジェクトで再利用するとき。
- ベクトル検索APIの表示用整形（プロンプト本文・参考文献行・Blobパス）

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- vectorSearchPresentation.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル vectorSearchPresentation.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-chatbot-functions/src/utils/vectorSearchPresentation.ts",
    "commit": "982a9016552750264f3265538d14071529d74eec",
    "sha256": "f8e57610f784877f5a0975d42639719ce989a2af315f547099546e824b689673",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot-functions/src/utils/vectorSearchPresentation.ts"
  },
  "provenance": [
    {
      "file": "vectorSearchPresentation.ts",
      "path": "narekomu-ai-chatbot-functions/src/utils/vectorSearchPresentation.ts",
      "commit": "982a9016552750264f3265538d14071529d74eec",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
