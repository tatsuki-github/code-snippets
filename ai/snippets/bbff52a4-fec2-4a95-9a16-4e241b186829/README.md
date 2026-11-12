# messageTimestamp

ID: bbff52a4-fec2-4a95-9a16-4e241b186829
Revision: 1
Fingerprint: bdb5249e71c645d16a4c86948be6deb7a16ecf73a4dbe6e3c91603a3fb2f5e31

## 用途
ISO / locale 混在の message.timestamp をミリ秒に正規化する
- messageTimestamp.ts の処理を他プロジェクトで再利用するとき。
- ISO / locale 混在の message.timestamp をミリ秒に正規化する

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- messageTimestamp.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル messageTimestamp.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/messageTimestamp.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "4e40f155e902c66a6f8c105a957cd299b85aedacfedd3fdebd2c9f125ef77517",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/messageTimestamp.ts"
  },
  "provenance": [
    {
      "file": "messageTimestamp.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/messageTimestamp.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
