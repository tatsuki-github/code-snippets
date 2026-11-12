# platformUserMenuLoader（narekomu-ai-admin）

ID: 83ef742b-6e5e-4cbc-bfbe-fc4ec799d090
Revision: 1
Fingerprint: 73032e43520dd8eb2ef545f69fa99f582b086aa55e147acfabbb862282ad8e8b

## 用途
Loader for the auth-served platform user-menu widget.
- platformUserMenuLoader.ts の処理を他プロジェクトで再利用するとき。
- Loader for the auth-served platform user-menu widget.

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- platformUserMenuLoader.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル platformUserMenuLoader.ts を配置し、import/パスを調整する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-admin/frontend/src/lib/platformUserMenuLoader.ts",
    "commit": "3c7ec1a26edb202d6f8dcbf8b487dd3849931621",
    "sha256": "1fb82596cb48c5192bc1e525293dcb15841c0a93e424416e2a724dd6918b594e",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-admin/frontend/src/lib/platformUserMenuLoader.ts"
  },
  "provenance": [
    {
      "file": "platformUserMenuLoader.ts",
      "path": "narekomu-ai-admin/frontend/src/lib/platformUserMenuLoader.ts",
      "commit": "3c7ec1a26edb202d6f8dcbf8b487dd3849931621",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
