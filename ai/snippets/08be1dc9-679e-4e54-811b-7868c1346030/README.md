# pdfReferenceDisplay

ID: 08be1dc9-679e-4e54-811b-7868c1346030
Revision: 1
Fingerprint: 05af9a5173d34c321308935488b5e81bfc5b17a198ca45b007ed939ebeddab16

## 用途
複数ページ結合テキスト上で highlightSpans のオフセットを調整する
- pdfReferenceDisplay の処理を他プロジェクトで再利用するとき。
- 複数ページ結合テキスト上で highlightSpans のオフセットを調整する

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- pdfReferenceDisplay.ts
- vectorSearchTitle.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 同梱ファイル(pdfReferenceDisplay.ts, vectorSearchTitle.ts)を同じディレクトリに配置する。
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
- 対象アプリの型チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/frontend/src/utils/pdfReferenceDisplay.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "83b40dc8a47d31ba0b019265cd6f490abea5d5322581fd91c23aff3190a60efa",
    "modified": true,
    "scannedFrom": "narekomu-ai-chatbot/frontend/src/utils/pdfReferenceDisplay.ts"
  },
  "provenance": [
    {
      "file": "pdfReferenceDisplay.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/pdfReferenceDisplay.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出（相対import書き換えあり）。"
    },
    {
      "file": "vectorSearchTitle.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/vectorSearchTitle.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出（相対import書き換えあり）。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
