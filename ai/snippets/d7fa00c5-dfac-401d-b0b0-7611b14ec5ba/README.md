# type-guards

ID: d7fa00c5-dfac-401d-b0b0-7611b14ec5ba
Revision: 1
Fingerprint: ccb35b261192ba69b60fcc897546445ac4aa04c1fbb16ba54db3f77b2921df94

## 用途
type-guards — 再利用可能なカスタム型ガード
- type-guards.ts の処理を他プロジェクトで再利用するとき。
- type-guards — 再利用可能なカスタム型ガード

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- type-guards.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル type-guards.ts を配置し、import/パスを調整する。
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
    "path": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/type-guards.ts",
    "commit": "ed597f30465397496c58379e8684a900e468fd78",
    "sha256": "21e5d7b59d36b91015da41784b428672837abc09919a3c3eb0a3f55d3ab46086",
    "modified": false,
    "scannedFrom": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/type-guards.ts"
  },
  "provenance": [
    {
      "file": "type-guards.ts",
      "path": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/type-guards.ts",
      "commit": "ed597f30465397496c58379e8684a900e468fd78",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
