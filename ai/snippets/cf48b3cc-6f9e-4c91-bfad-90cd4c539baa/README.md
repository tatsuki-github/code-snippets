# rateLimitClientIp

ID: cf48b3cc-6f9e-4c91-bfad-90cd4c539baa
Revision: 2
Fingerprint: 8f2254afa35d70f873b8ce2540103f3c0b5092881623e04e4671603c23ac3072

## 用途
レート制限キー用にクライアント IP 表記を正規化する。
- rateLimitClientIp.ts の処理を他プロジェクトで再利用するとき。
- レート制限キー用にクライアント IP 表記を正規化する。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: node; SSR: compatible
- net: 対応バージョン未確認 (builtin) Node.js builtin
- Node.js で使用する（node: の組み込みモジュールを使う）。

## 配置する実装
- rateLimitClientIp.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル rateLimitClientIp.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-admin/backend/src/utils/rateLimitClientIp.ts",
    "commit": "3c7ec1a26edb202d6f8dcbf8b487dd3849931621",
    "sha256": "828c33fc2ba1b212ca994925574f1db7bf75fb33e0d9b1009d7bbf92fa62b4f0",
    "modified": true,
    "scannedFrom": "aiplatform/narekomu-ai-admin/backend/src/utils/rateLimitClientIp.ts"
  },
  "provenance": [
    {
      "file": "rateLimitClientIp.ts",
      "path": "narekomu-ai-admin/backend/src/utils/rateLimitClientIp.ts",
      "commit": "3c7ec1a26edb202d6f8dcbf8b487dd3849931621",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
