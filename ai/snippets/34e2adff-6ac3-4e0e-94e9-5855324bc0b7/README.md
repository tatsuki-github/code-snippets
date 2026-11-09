# collectChatAttachmentRefs

ID: 34e2adff-6ac3-4e0e-94e9-5855324bc0b7
Revision: 1
Fingerprint: 3b96a905facabae064afccdac26f348cdb63b9ede5e54e0cefbc889f40dc57b4

## 用途
モデル送信用: blobPath がある非音声添付を attachmentRefs にまとめる（ADR 022）。
- collectChatAttachmentRefs.ts の処理を他プロジェクトで再利用するとき。
- モデル送信用: blobPath がある非音声添付を attachmentRefs にまとめる（ADR 022）。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- collectChatAttachmentRefs.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル collectChatAttachmentRefs.ts を配置し、import/パスを調整する。
3. Example.ts を参考に呼び出す。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/frontend/src/utils/collectChatAttachmentRefs.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "af17713f2e5be3fc4fafb3684c8ab0f4276d4a238e8fe98d8e79ef5a2c029f85",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/collectChatAttachmentRefs.ts"
  },
  "provenance": [
    {
      "file": "collectChatAttachmentRefs.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/collectChatAttachmentRefs.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
