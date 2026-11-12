# pdfOptions

ID: 99618abc-6dd1-41ac-b524-267cf2c282cd
Revision: 1
Fingerprint: c25f7c4b18b15e8d16d2730b0bbe6dead437541b2b0ad7d2108ae53dcc3a42e7

## 用途
When true, use standard multi-page paper. When false, one page sized to content height.
- pdfOptions.ts の処理を他プロジェクトで再利用するとき。
- When true, use standard multi-page paper. When false, one page sized to content height.

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- pdfOptions.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル pdfOptions.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-studio/frontend/src/utils/downloadConvert/pdfOptions.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "69c742f21f272c62a58e4149bd21cb341613738880be841b4bba5885fa8100c8",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-studio/frontend/src/utils/downloadConvert/pdfOptions.ts"
  },
  "provenance": [
    {
      "file": "pdfOptions.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/downloadConvert/pdfOptions.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
