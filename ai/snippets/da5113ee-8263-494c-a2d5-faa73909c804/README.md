# useLocalStorage

ID: da5113ee-8263-494c-a2d5-faa73909c804
Revision: 2
Fingerprint: 7c9440d28e95f4df0e25e9472cb6d9aed84ece315df3150c11fe12dc3333f237

## 用途
useLocalStorage — 型安全な localStorage Hook
- useLocalStorage の処理を他プロジェクトで再利用するとき。
- useLocalStorage — 型安全な localStorage Hook

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: browser; SSR: client-only
- react: >=18.0.0 (runtime) 導入条件に記載された下限。動作の確認範囲は検証記録を参照。
- React 18以上が必要。

## 配置する実装
- useLocalStorage.ts
- type-guards.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 同梱ファイル(useLocalStorage.ts, type-guards.ts)を同じディレクトリに配置する。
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
- 対象アプリの型チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/hooks/useLocalStorage.ts",
    "commit": "ed597f30465397496c58379e8684a900e468fd78",
    "sha256": "60d0d9bce01c5722400bf213cf97e685c832d10a214b74c453ef1b910fa73f4f",
    "modified": true,
    "scannedFrom": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/hooks/useLocalStorage.ts"
  },
  "provenance": [
    {
      "file": "useLocalStorage.ts",
      "path": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/hooks/useLocalStorage.ts",
      "commit": "ed597f30465397496c58379e8684a900e468fd78",
      "note": "スキャン抽出（相対import書き換えあり）。"
    },
    {
      "file": "type-guards.ts",
      "path": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/type-guards.ts",
      "commit": "ed597f30465397496c58379e8684a900e468fd78",
      "note": "スキャン抽出（相対import書き換えあり）。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
