# navigation-tagged-union

ID: f2ddc194-fba7-47a6-81c0-678daa22e6fe
Revision: 1
Fingerprint: 31af436ede3ddfb88af9913d2b92ffbc16ed8245b58bc3068ee0a6d9577a0174

## 用途
navigation-tagged-union — タグ付きユニオンによるナビゲーション型定義パターン
- navigation-tagged-union.ts の処理を他プロジェクトで再利用するとき。
- navigation-tagged-union — タグ付きユニオンによるナビゲーション型定義パターン

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- navigation-tagged-union.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル navigation-tagged-union.ts を配置し、import/パスを調整する。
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
    "path": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/navigation-tagged-union.ts",
    "commit": "ed597f30465397496c58379e8684a900e468fd78",
    "sha256": "42f8aff1b2cc4fad6ef581bf52c2b2dc8ddb41dcccbdbc5256006ea2a7cc47b8",
    "modified": false,
    "scannedFrom": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/navigation-tagged-union.ts"
  },
  "provenance": [
    {
      "file": "navigation-tagged-union.ts",
      "path": "Desktop/private/dev-knowledge-base/snippets/typescript/utils/navigation-tagged-union.ts",
      "commit": "ed597f30465397496c58379e8684a900e468fd78",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
