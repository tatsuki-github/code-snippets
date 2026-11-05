# pub-form-error-message

ID: 49f92f6e-9a5d-463b-a8c4-b1187ef0a26e
Revision: 1
Fingerprint: 484fea55e1b2b9e2462a08045fc276b4a2c9d3d679ee91764291a7377d8724ad

## 用途
`/pub/new` および `/pub/[slug]/edit` のクエリ `error` / `message` を人が読める文にする
- pub-form-error-message.ts の処理を他プロジェクトで再利用するとき。
- `/pub/new` および `/pub/[slug]/edit` のクエリ `error` / `message` を人が読める文にする

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- pub-form-error-message.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル pub-form-error-message.ts を配置し、import/パスを調整する。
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
    "path": "Desktop/private/owntra/src/lib/pub-form-error-message.ts",
    "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
    "sha256": "dac5510a42501ff9a240025a35ac3cdde6ed88b95163eaf43bd6b9ddf99c7380",
    "modified": false,
    "scannedFrom": "Desktop/private/owntra/src/lib/pub-form-error-message.ts"
  },
  "provenance": [
    {
      "file": "pub-form-error-message.ts",
      "path": "Desktop/private/owntra/src/lib/pub-form-error-message.ts",
      "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
