# askAnswerLinks

ID: a9ffcccc-d80a-4e03-a6d9-d4f57cfd2b88
Revision: 1
Fingerprint: cec82ae2ca4545ce516b173ee38449eb37544b19e29c89759a72ff68d5e72275

## 用途
Split answer text on citation markers like [1], [2].
- askAnswerLinks.ts の処理を他プロジェクトで再利用するとき。
- Split answer text on citation markers like [1], [2].

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- askAnswerLinks.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル askAnswerLinks.ts を配置し、import/パスを調整する。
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
    "path": "rd-knowledge-graph/frontend/src/lib/askAnswerLinks.ts",
    "commit": "35c28e3ea8a37736f74702c55661a01b4cedb159",
    "sha256": "ea70ffbf0d82bb7452e5db37c9523e328e0cf0d55897a637ffc3fda8fcd66f99",
    "modified": false,
    "scannedFrom": "aiplatform/rd-knowledge-graph/frontend/src/lib/askAnswerLinks.ts"
  },
  "provenance": [
    {
      "file": "askAnswerLinks.ts",
      "path": "rd-knowledge-graph/frontend/src/lib/askAnswerLinks.ts",
      "commit": "35c28e3ea8a37736f74702c55661a01b4cedb159",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
