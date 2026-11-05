# sse

ID: 2e870f77-26d2-439b-871c-bb62d788c2b7
Revision: 1
Fingerprint: 6c4fd16624640b45c21eacf8fc27a2c13ace05db33c3a7cf5ce5d673cc14753f

## 用途
True after client disconnect or close().
- sse.ts の処理を他プロジェクトで再利用するとき。
- True after client disconnect or close().

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible
- express: 対応バージョン未確認 (runtime) 元コードに依存。
- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- sse.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル sse.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-admin/backend/src/utils/sse.ts",
    "commit": "3c7ec1a26edb202d6f8dcbf8b487dd3849931621",
    "sha256": "ac484ca6015ce7e99b901cfa5f284b5121056b234c090a73269bc6483c217de5",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-admin/backend/src/utils/sse.ts"
  },
  "provenance": [
    {
      "file": "sse.ts",
      "path": "narekomu-ai-admin/backend/src/utils/sse.ts",
      "commit": "3c7ec1a26edb202d6f8dcbf8b487dd3849931621",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
