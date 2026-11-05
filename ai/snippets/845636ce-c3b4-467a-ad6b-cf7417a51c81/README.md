# platformUserMenuLoader

ID: 845636ce-c3b4-467a-ad6b-cf7417a51c81
Revision: 1
Fingerprint: c26751b69b15b98000af30c00399adab92120e84fb603866da5078b91f45fe75

## 用途
Canonical loader for the auth-served platform user-menu widget.
- platformUserMenuLoader.ts の処理を他プロジェクトで再利用するとき。
- Canonical loader for the auth-served platform user-menu widget.

## 適さない場面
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
    "path": "narekomu-ai-console/frontend/src/lib/platformUserMenuLoader.ts",
    "commit": "c1e216b1696edbfeabe67dc5c2c68dd521797c59",
    "sha256": "5193c44dea77ad6bac8ce03186a449f999b227c51029cb35a1c8d114ffed146e",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-console/frontend/src/lib/platformUserMenuLoader.ts"
  },
  "provenance": [
    {
      "file": "platformUserMenuLoader.ts",
      "path": "narekomu-ai-console/frontend/src/lib/platformUserMenuLoader.ts",
      "commit": "c1e216b1696edbfeabe67dc5c2c68dd521797c59",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
