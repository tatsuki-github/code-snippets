# imageLogMetadata

ID: c04873ed-2717-4244-b44f-b8c0b3e46f9f
Revision: 1
Fingerprint: 107645c145719dc2208a1ca4584fb840bf8c222fbe38e85a74ee371fe35c6588

## 用途
Normalize image dimensions/quality for API logs across GPT-Image response and request shapes.
- imageLogMetadata.ts の処理を他プロジェクトで再利用するとき。
- Normalize image dimensions/quality for API logs across GPT-Image response and request shapes.

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- imageLogMetadata.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル imageLogMetadata.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-studio/backend/src/utils/imageLogMetadata.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "e96147c024d9eb545be6c07a8f7256ae778fd8f22c8a09c9224f8f8c452d403f",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-studio/backend/src/utils/imageLogMetadata.ts"
  },
  "provenance": [
    {
      "file": "imageLogMetadata.ts",
      "path": "narekomu-ai-agent-studio/backend/src/utils/imageLogMetadata.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
