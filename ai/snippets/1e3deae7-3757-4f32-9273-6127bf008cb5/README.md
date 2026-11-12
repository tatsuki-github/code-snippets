# resolvePersistSystemMessageForInline

ID: 1e3deae7-3757-4f32-9273-6127bf008cb5
Revision: 1
Fingerprint: 8d6acca3b5f1e267d5afb02d0a8f11559d77636bb7d74e1779a345ad6c855e05

## 用途
インライン永続リクエストに載せるシステム文（フッター編集内容のスナップショット）。
- resolvePersistSystemMessageForInline.ts の処理を他プロジェクトで再利用するとき。
- インライン永続リクエストに載せるシステム文（フッター編集内容のスナップショット）。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- resolvePersistSystemMessageForInline.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル resolvePersistSystemMessageForInline.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/resolvePersistSystemMessageForInline.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "78550a4ff8ad6c93fa678f8739746eb827af0968a4975ed0329d7d66928e6b85",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/resolvePersistSystemMessageForInline.ts"
  },
  "provenance": [
    {
      "file": "resolvePersistSystemMessageForInline.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/resolvePersistSystemMessageForInline.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
