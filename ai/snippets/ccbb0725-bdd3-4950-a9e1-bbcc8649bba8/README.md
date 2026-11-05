# formatRelativeTimeJa

ID: ccbb0725-bdd3-4950-a9e1-bbcc8649bba8
Revision: 1
Fingerprint: eae5faa2fc3aea28a1a53e2db091199c2ff2604e34aa71221d61953f08ae51b6

## 用途
ISO 等の日時文字列を日本語の相対表現にする（例: 3分前）。
- formatRelativeTimeJa.ts の処理を他プロジェクトで再利用するとき。
- ISO 等の日時文字列を日本語の相対表現にする（例: 3分前）。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- formatRelativeTimeJa.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル formatRelativeTimeJa.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-chatbot/frontend/src/utils/formatRelativeTimeJa.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "a91f8d0d1a003453b49ac3b87cd701a9c911b052cfdc02ea89735252f15d7429",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/formatRelativeTimeJa.ts"
  },
  "provenance": [
    {
      "file": "formatRelativeTimeJa.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/formatRelativeTimeJa.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
