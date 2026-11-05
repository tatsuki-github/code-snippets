# authCookiePrefix

ID: 034e8e16-0b9b-42f9-a256-1b838c0b9b7c
Revision: 1
Fingerprint: 55aaee6eaa3a3bd396b385b6d5f21c719f120764e5659328dfdbf98954ec6af3

## 用途
Prepended to auth cookie names when set (e.g. `dev.` → `dev.sid_admin`).
- authCookiePrefix.ts の処理を他プロジェクトで再利用するとき。
- Prepended to auth cookie names when set (e.g. `dev.` → `dev.sid_admin`).

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- authCookiePrefix.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル authCookiePrefix.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-auth/backend/src/utils/authCookiePrefix.ts",
    "commit": "9434a46f6f6b1c69b6d5ce6587f9085d906d5127",
    "sha256": "7c205b399d7a73ef25352ecb87c5e0f90bfb9c6c150dd14628370755ea2bf056",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-auth/backend/src/utils/authCookiePrefix.ts"
  },
  "provenance": [
    {
      "file": "authCookiePrefix.ts",
      "path": "narekomu-ai-auth/backend/src/utils/authCookiePrefix.ts",
      "commit": "9434a46f6f6b1c69b6d5ce6587f9085d906d5127",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
