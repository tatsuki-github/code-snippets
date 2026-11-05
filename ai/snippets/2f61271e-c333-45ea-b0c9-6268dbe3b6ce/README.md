# storageConnectionString

ID: 2f61271e-c333-45ea-b0c9-6268dbe3b6ce
Revision: 1
Fingerprint: 1756a0b199b50f7a61964237ff5b567038dd2a567ed90b2d492055e83c6ab063

## 用途
Azure Storage 接続文字列からアカウント名・キーを取り出す（キー名の揺れに対応）。
- storageConnectionString.ts の処理を他プロジェクトで再利用するとき。
- Azure Storage 接続文字列からアカウント名・キーを取り出す（キー名の揺れに対応）。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- storageConnectionString.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル storageConnectionString.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-admin/backend/src/utils/storageConnectionString.ts",
    "commit": "3c7ec1a26edb202d6f8dcbf8b487dd3849931621",
    "sha256": "e73e945305ce957bc24defa89c40e6aea28835a14bd26e9a2d84bbaee0358fa9",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-admin/backend/src/utils/storageConnectionString.ts"
  },
  "provenance": [
    {
      "file": "storageConnectionString.ts",
      "path": "narekomu-ai-admin/backend/src/utils/storageConnectionString.ts",
      "commit": "3c7ec1a26edb202d6f8dcbf8b487dd3849931621",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
