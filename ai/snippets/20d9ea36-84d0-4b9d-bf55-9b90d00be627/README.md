# pendingNavigationRegistry

ID: 20d9ea36-84d0-4b9d-bf55-9b90d00be627
Revision: 1
Fingerprint: 3491a63af99a3ab567f01d7af1100a420aa068f0d1cc4bb5b3be842c7fe7305c

## 用途
離脱確定時（ルート遷移・画面内操作）に呼ぶ。未指定なら何もしない
- pendingNavigationRegistry.ts の処理を他プロジェクトで再利用するとき。
- 離脱確定時（ルート遷移・画面内操作）に呼ぶ。未指定なら何もしない

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- pendingNavigationRegistry.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル pendingNavigationRegistry.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-console/frontend/src/utils/pendingNavigationRegistry.ts",
    "commit": "db7b7dd88ccd2341113885ea1e6a1ad54a4f4b8a",
    "sha256": "3999539a1f7fe7efb70ff3567581c9f5fd0f226a2928152f2c8a39f18f1ece6d",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-console/frontend/src/utils/pendingNavigationRegistry.ts"
  },
  "provenance": [
    {
      "file": "pendingNavigationRegistry.ts",
      "path": "narekomu-ai-console/frontend/src/utils/pendingNavigationRegistry.ts",
      "commit": "db7b7dd88ccd2341113885ea1e6a1ad54a4f4b8a",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
