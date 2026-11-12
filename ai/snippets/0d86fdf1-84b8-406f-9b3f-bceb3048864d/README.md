# is-private-page-table-missing-error

ID: 0d86fdf1-84b8-406f-9b3f-bceb3048864d
Revision: 1
Fingerprint: a8998cce64f6b0d8c1732334b3b8d0117fc3f18ff6b5af19f9126d77287f7dba

## 用途
Supabase PostgREST が `PrivatePage` をスキーマに持たないとき（未マイグレーション等）のエラーか
- is-private-page-table-missing-error.ts の処理を他プロジェクトで再利用するとき。
- Supabase PostgREST が `PrivatePage` をスキーマに持たないとき（未マイグレーション等）のエラーか

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- is-private-page-table-missing-error.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル is-private-page-table-missing-error.ts を配置し、import/パスを調整する。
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
    "path": "Desktop/private/owntra/src/lib/is-private-page-table-missing-error.ts",
    "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
    "sha256": "02a6e0a94f2eb740c33365c9a1d6f86603461beb67a070bcd0f8b4c13233f6a7",
    "modified": false,
    "scannedFrom": "Desktop/private/owntra/src/lib/is-private-page-table-missing-error.ts"
  },
  "provenance": [
    {
      "file": "is-private-page-table-missing-error.ts",
      "path": "Desktop/private/owntra/src/lib/is-private-page-table-missing-error.ts",
      "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
