# exploreUrl

ID: ce580e2c-f6e4-4de1-9dcd-d636ebf3055d
Revision: 1
Fingerprint: cd3d16d410ebdaa431b3c296319ef32e63c08ee76054e0dc0aadffcb767210b6

## 用途
Exploration state mirrored in the page URL for reload / share.
- exploreUrl.ts の処理を他プロジェクトで再利用するとき。
- Exploration state mirrored in the page URL for reload / share.

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- exploreUrl.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル exploreUrl.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-console/frontend/src/features/knowledge-graph/lib/exploreUrl.ts",
    "commit": "c1e216b1696edbfeabe67dc5c2c68dd521797c59",
    "sha256": "2cd54eecc102d607c8494247892b6e38bb4e5a4e37aa532f5ea7f31e55dcb82a",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-console/frontend/src/features/knowledge-graph/lib/exploreUrl.ts"
  },
  "provenance": [
    {
      "file": "exploreUrl.ts",
      "path": "narekomu-ai-console/frontend/src/features/knowledge-graph/lib/exploreUrl.ts",
      "commit": "c1e216b1696edbfeabe67dc5c2c68dd521797c59",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
