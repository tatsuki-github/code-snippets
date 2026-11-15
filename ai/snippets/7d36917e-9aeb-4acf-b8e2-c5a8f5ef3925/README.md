# walkEnvFiles

ID: 7d36917e-9aeb-4acf-b8e2-c5a8f5ef3925
Revision: 2
Fingerprint: 22f711b094a5063276e7fa9adcfbd11106776084b4f53cb8ca0d669d5e444d68

## 用途
walkEnvFiles.ts の再利用可能な処理。
- walkEnvFiles.ts の処理を他プロジェクトで再利用するとき。
- walkEnvFiles.ts の再利用可能な処理。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: node; SSR: compatible
- fs: 対応バージョン未確認 (builtin) Node.js builtin
- path: 対応バージョン未確認 (builtin) Node.js builtin
- Node.js で使用する（node: の組み込みモジュールを使う）。

## 配置する実装
- walkEnvFiles.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル walkEnvFiles.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-aegis/backend/src/lib/walkEnvFiles.ts",
    "commit": "87dbb9a916237b47ff4603fab096cad97c09cb30",
    "sha256": "f7587b82307cfdc5d8bb3269fc4f2d84e49526280e8ba1a9f277e23c0e305fac",
    "modified": false,
    "scannedFrom": "narekomu-ai-aegis/backend/src/lib/walkEnvFiles.ts"
  },
  "provenance": [
    {
      "file": "walkEnvFiles.ts",
      "path": "narekomu-ai-aegis/backend/src/lib/walkEnvFiles.ts",
      "commit": "87dbb9a916237b47ff4603fab096cad97c09cb30",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
