# vectorSearchTitle

ID: 8871114b-dcb3-41b2-b28b-ce846ee8343c
Revision: 1
Fingerprint: 704cf6b56a4ebefb6fcdda72926f39349b33c1727500dc2a5dc6ec998bb38d52

## 用途
ベクトル検索 API 2.1 の vectorSearchResults.title 用。
- vectorSearchTitle.ts の処理を他プロジェクトで再利用するとき。
- ベクトル検索 API 2.1 の vectorSearchResults.title 用。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- vectorSearchTitle.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル vectorSearchTitle.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/vectorSearchTitle.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "bbd155f1d97346e5245c182b82e819a92b56f6bc575488bce3ee36cd3aca1063",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/vectorSearchTitle.ts"
  },
  "provenance": [
    {
      "file": "vectorSearchTitle.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/vectorSearchTitle.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
