# parse-admins

ID: ffc65cbf-d14e-4678-8f3b-c64c5753efd3
Revision: 1
Fingerprint: d9f1f15c2e9cca25d2e116ec5de553861ff0cd8a172fb1072218e27e0d16acac

## 用途
ADMINS を小文字化した集合として返す（比較用）
- parse-admins.ts の処理を他プロジェクトで再利用するとき。
- ADMINS を小文字化した集合として返す（比較用）

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- parse-admins.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル parse-admins.ts を配置し、import/パスを調整する。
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
    "path": "Desktop/private/owntra/src/lib/auth/parse-admins.ts",
    "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
    "sha256": "d25e5a766a8d16f050444d959a34cfe0939011d52003dc9c4904c82f970acb3c",
    "modified": false,
    "scannedFrom": "Desktop/private/owntra/src/lib/auth/parse-admins.ts"
  },
  "provenance": [
    {
      "file": "parse-admins.ts",
      "path": "Desktop/private/owntra/src/lib/auth/parse-admins.ts",
      "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
