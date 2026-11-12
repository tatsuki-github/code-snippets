# useMediaQuery

ID: 6bf4b237-ecb8-4451-8e2c-d30fdbd66993
Revision: 2
Fingerprint: 6c8f7f9e875f8786bc44d9caa108ecfa5882aac03fdc17dd64c2f2af00d42b1a

## 用途
useMediaQuery — メディアクエリ Hook（レスポンシブ対応）
- useMediaQuery の処理を他プロジェクトで再利用するとき。
- useMediaQuery — メディアクエリ Hook（レスポンシブ対応）

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: browser; SSR: client-only
- react: >=18.0.0 (runtime) 導入条件に記載された下限。動作の確認範囲は検証記録を参照。
- React 18以上が必要。

## 配置する実装
- useMediaQuery.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 同梱ファイル(useMediaQuery.ts)を同じディレクトリに配置する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/hooks/useMediaQuery.ts",
    "commit": "ed597f30465397496c58379e8684a900e468fd78",
    "sha256": "406fecb17c41de4e841de52873745eb026b36b74a92ac145d06f54d0a534f4a7",
    "modified": true,
    "scannedFrom": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/hooks/useMediaQuery.ts"
  },
  "provenance": [
    {
      "file": "useMediaQuery.ts",
      "path": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/hooks/useMediaQuery.ts",
      "commit": "ed597f30465397496c58379e8684a900e468fd78",
      "note": "スキャン抽出（相対import書き換えあり）。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
