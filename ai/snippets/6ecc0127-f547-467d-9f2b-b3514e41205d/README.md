# codeInterpreterFileDownloadHref

ID: 6ecc0127-f547-467d-9f2b-b3514e41205d
Revision: 1
Fingerprint: ef96b933cf262528f3c4bce97321eefc7ac88c8740b09810c82970e96140b312

## 用途
コード実行成果物の Markdown ダウンロードリンク（`#?index=` / `#?fileId=`）を解析する。
- codeInterpreterFileDownloadHref.ts の処理を他プロジェクトで再利用するとき。
- コード実行成果物の Markdown ダウンロードリンク（`#?index=` / `#?fileId=`）を解析する。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- codeInterpreterFileDownloadHref.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル codeInterpreterFileDownloadHref.ts を配置し、import/パスを調整する。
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
- typecheck: Node v24.22.1; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/frontend/src/utils/codeInterpreterFileDownloadHref.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "7e6168261fa21c5403b8d07464db1621125e9dc87c5e6d1ad009916ae934bcd1",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/codeInterpreterFileDownloadHref.ts"
  },
  "provenance": [
    {
      "file": "codeInterpreterFileDownloadHref.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/codeInterpreterFileDownloadHref.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
