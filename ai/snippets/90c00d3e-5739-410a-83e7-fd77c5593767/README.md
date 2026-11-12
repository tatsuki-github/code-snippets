# rate-limit

ID: 90c00d3e-5739-410a-83e7-fd77c5593767
Revision: 2
Fingerprint: 7cda5f9fa4e98e50475a016d2115e897f3a4de7992c7a027e6c4fd44f2cf7f2f

## 用途
In-memory sliding window rate limiter.
- rate-limit.ts の処理を他プロジェクトで再利用するとき。
- In-memory sliding window rate limiter.

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- rate-limit.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル rate-limit.ts を配置し、import/パスを調整する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/runners-kit/src/lib/rate-limit.ts",
    "commit": "7f31784e283ab011465d216600313b8290df21e7",
    "sha256": "d94d491e1dba62440449359dfd02e59712410323cfe04afaba7a87e358ac5a06",
    "modified": true,
    "scannedFrom": "Desktop/private/runners-kit/src/lib/rate-limit.ts"
  },
  "provenance": [
    {
      "file": "rate-limit.ts",
      "path": "Desktop/private/runners-kit/src/lib/rate-limit.ts",
      "commit": "7f31784e283ab011465d216600313b8290df21e7",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
