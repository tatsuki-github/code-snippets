# private-form-error-message

ID: b3e14c7f-1181-4924-b22e-381b62697d7b
Revision: 1
Fingerprint: 0f488f1a875c14b407e0138fa0a5176e41a37e7367b00265e84f7c03da6d9e70

## 用途
`/prv/new` および `/prv/[slug]/edit` のクエリ `error` / `message` を人が読める文にする
- private-form-error-message.ts の処理を他プロジェクトで再利用するとき。
- `/prv/new` および `/prv/[slug]/edit` のクエリ `error` / `message` を人が読める文にする

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- private-form-error-message.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル private-form-error-message.ts を配置し、import/パスを調整する。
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
    "path": "Desktop/private/owntra/src/lib/private-form-error-message.ts",
    "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
    "sha256": "be41b612e1b287d2f05e68e18e888d2bf26ad1dc8be0ae227c86699958ebd69d",
    "modified": false,
    "scannedFrom": "Desktop/private/owntra/src/lib/private-form-error-message.ts"
  },
  "provenance": [
    {
      "file": "private-form-error-message.ts",
      "path": "Desktop/private/owntra/src/lib/private-form-error-message.ts",
      "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
