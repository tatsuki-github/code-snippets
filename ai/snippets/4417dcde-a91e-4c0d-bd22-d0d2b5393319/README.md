# IdAliasConverter

ID: 4417dcde-a91e-4c0d-bd22-d0d2b5393319
Revision: 1
Fingerprint: 2fd42be29d5acf6bb77855e1941635077b0bfb7dc398eef8db548436a5a9fa02

## 用途
Utility functions for converting between real node IDs and aliases (n1, n2, n3...)
- IdAliasConverter.ts の処理を他プロジェクトで再利用するとき。
- Utility functions for converting between real node IDs and aliases (n1, n2, n3...)

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- IdAliasConverter.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル IdAliasConverter.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-studio/backend/src/agent/utils/IdAliasConverter.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "5e01f5c76a19ec69a0f008ea6629449977b0aeb97e9efe22c8243a41026c3641",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-studio/backend/src/agent/utils/IdAliasConverter.ts"
  },
  "provenance": [
    {
      "file": "IdAliasConverter.ts",
      "path": "narekomu-ai-agent-studio/backend/src/agent/utils/IdAliasConverter.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
