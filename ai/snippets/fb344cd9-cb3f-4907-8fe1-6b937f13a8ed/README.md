# chatMessageTimeline

ID: fb344cd9-cb3f-4907-8fe1-6b937f13a8ed
Revision: 2
Fingerprint: d63fd626e8b0e887b0d83b0b11350423b2303c05d04eda2b89d54c9b1a06eed6

## 用途
チャット画面の「自分のメッセージ」タイムラインと、履歴アンカーへのジャンプ用。
- chatMessageTimeline.ts の処理を他プロジェクトで再利用するとき。
- チャット画面の「自分のメッセージ」タイムラインと、履歴アンカーへのジャンプ用。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: browser; SSR: compatible

- ブラウザで使用する（window / document / navigator などの DOM API を使う）。

## 配置する実装
- chatMessageTimeline.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル chatMessageTimeline.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/chatMessageTimeline.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "0201f5744d3395c44f03bd4f5e492af7312c1a5e1ddd854723de56228a012c07",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/chatMessageTimeline.ts"
  },
  "provenance": [
    {
      "file": "chatMessageTimeline.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/chatMessageTimeline.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
